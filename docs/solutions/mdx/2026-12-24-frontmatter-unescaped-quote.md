---
title: "제목의 큰따옴표를 그대로 넣은 frontmatter — 파일 하나가 validate·lint 전체를 이름 없이 멈춤"
date: "2026-12-24"
category: mdx
severity: medium
tags: [frontmatter, yaml, escape, silent-failure, validation]
related_commits: []
---

## 증상

- `pnpm new-entry` 에 `RAG 검색 품질 "실험" 노트` 같은 제목을 넣으면 `title: "RAG 검색 품질 "실험" 노트"` 가 써진다. YAML 로 읽을 수 없는 파일.
- 그 파일 하나 때문에 `validate-content.mjs` 와 `lint-content.mjs` 가 **어느 파일인지 말하지 않고** js-yaml 스택만 찍고 멈춘다 (나머지 1163개도 검사 안 됨). prebuild 가 validate 라 빌드도 막힌다.
- 날짜는 `toISOString()` (UTC) 이라 한국 시간 00:00~08:59 에 만든 글이 전날로 찍혔다.

## 재발 이력

1. cycle 1797 — `auto-ingest.yml` 이 워커 제목을 Journal frontmatter 에 넣을 때 `"` → `\"` 뒤 백슬래시를 다시 두 배로 늘려 `\\"` 가 됨. 회귀 테스트 `auto-ingest-frontmatter-escape.test.mjs`.
2. cycle 1881 — `scripts/new-entry.mjs` 가 `"${title}"` / `"${description}"` 를 escape 없이 넣음. 실물 대조(실제 CLI 를 TTY 처럼 입력하며 실행)로 발견.

## 원인

YAML 큰따옴표 스칼라에 사용자·외부 문자열을 문자열 보간으로 넣었다. 셸·템플릿 리터럴로 직접 escape 하면 `"`·`\`·개행 중 하나를 빠뜨린다.

## 해결

- **값은 `JSON.stringify(value)` 로 넣는다.** JSON 문자열은 YAML 큰따옴표 스칼라로 그대로 유효하다 (`"`, `\`, 개행, 제어문자 모두 처리). 셸이면 `jq -Rn --arg v "$X" '$v'`.
- 생성 함수를 분리해 **gray-matter 로 다시 읽어 원래 값과 같은지** 테스트한다 (`scripts/__tests__/new-entry.test.mjs`: `"`, `\`, `#`/`-` 시작, 콜론).
- 검사 쪽: `validate-content.mjs` 는 frontmatter 파싱 실패를 그 파일만의 `❌ <경로> (frontmatter YAML 에러)` 로 세고 계속 진행, `lint-content.mjs` 는 경로를 붙여 실패.

## 확인 방법

내부 고정 문자열만 넣는 생성기(`generate-weekly-report.mjs` 의 `"${title}"` 는 `${year}년 ${weekNum}주차` 뿐)는 대상 아님. 외부 입력이 들어가는 곳만:

```bash
grep -rnE '(title|description|summary|source|name): *"\$\{' scripts .github/workflows | grep -v __tests__
```
