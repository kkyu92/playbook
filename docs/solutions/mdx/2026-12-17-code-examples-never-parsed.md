---
title: "코드 예제 42건이 문법 오류인데 검증은 '정상' — 펜스 안을 아무도 파싱하지 않음"
date: "2026-12-17"
category: mdx
severity: medium
tags: [code-block, validation, silent-failure, llm-generation, prompt]
related_commits: []
---

## 증상

- 활성 글 912개에서 python·json·js/ts 블록 42건이 표기한 언어로 파싱되지 않음. validate·CI·빌드는 모두 통과.
- 절반가량은 실제 오류: `class X(BaseModel:`, f-string 중괄호, 겹친 따옴표, 잘린 정규식, 코드 안 ``` 때문에 펜스가 일찍 닫혀 화면이 깨짐.
- 나머지는 언어 표기 문제: 의사코드를 `python`, 주석 있는 JSON 을 `json` 으로 표기.
- GitHub Actions 예제 1건은 `${{ github.base_ref }}` 가 `(github.base_ref)`, `@v4` 가 `(v4)` 로 적혀 있었음 (YAML 로는 유효해 이 검사로도 안 잡힘).

## 원인

1. MDX 컴파일러는 펜스 안을 글자로만 본다. 코드 문법을 보는 단계가 없었다. cycle 1747 의 Mermaid 와 같은 사각지대.
2. 생성 프롬프트의 "중괄호는 괄호()로 교체" 규칙에 코드 블록 예외가 없었다. `${{ }}` 변형은 이 규칙을 코드에 적용한 결과로 추정 (생성 당시 기록이 없어 확정은 아님).

## 해결

1. `scripts/lib/code-syntax.mjs` — python 은 `ast.parse`, json 은 `JSON.parse`, js/ts 는 typescript 로 파싱만. 전체 0.3초.
2. `generate-lesson.mjs` 검증기에 연결 (실패하면 재생성), 프롬프트에 코드 블록 예외 명시.
3. `scripts/__tests__/code-syntax.test.mjs` — 활성 글 전체를 CI 에서 검사.

## 예방

- 파싱 통과는 "동작한다" 가 아니다. 같은 글들에서 정의되지 않은 변수, 항상 거짓인 조건, 없는 CLI 플래그가 따로 나왔다. 예제를 고칠 때는 실행해 본다.
- 검사하지 않는 것: bash (`<자리표시자>` 오탐), yaml, `{ ... }` 생략이 든 js/ts, python3 이 없는 환경의 python.
