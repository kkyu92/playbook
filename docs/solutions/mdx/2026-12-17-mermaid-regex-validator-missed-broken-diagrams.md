---
title: "Mermaid 다이어그램 725개 중 142개가 안 그려지는데 검증은 '정상' — 정규식 검증기의 사각지대"
date: "2026-12-17"
category: mdx
severity: high
tags: [mermaid, validation, silent-failure, llm-generation]
related_commits: []
---

## 증상

- `pnpm validate` 는 매번 "✅ 모든 MDX + Mermaid 블록 정상". CI·빌드도 통과.
- 실제 Mermaid 로 돌리면 725개 블록 중 **142개가 오류** (보관 안 된 글 104개). 위키 화면에는 그림 대신 오류 상자가 나온다.
- 경보 없음. cycle 1747 에서 중복 글을 읽다가 `;;` 로 끝나는 줄이 이상해 전체를 파싱해 보고 발견.

## 원인

`scripts/lib/mermaid-fix.mjs` 는 **아는 형태만** 보는 정규식이다. 괄호 검사가 `[라벨]` 과 `|라벨|` 에만 있고
마름모 `{라벨 (LLM)}` 에는 없었다. 142개 중 95개가 이 보정과 화살표·대소문자 보정으로 풀렸다.
나머지는 `end` 중복, `-- >`, `SubGraph`, 닫는 괄호 짝 안 맞음처럼 제각각이라 정규식으로 미리 적어 둘 수 없다.

화면이 쓰는 파서를 검증에서 한 번도 부르지 않은 것이 근본 원인이다.

## 해결

1. `scripts/lib/mermaid-parse.mjs` — 화면과 같은 `mermaid` 패키지로 파싱. DOM 이 없어 죽는 `dompurify` 만 통과 함수로 바꾼다.
   전체 725개에 약 1.7초.
2. `validate-content.mjs` (빌드 전 단계) 와 `generate-lesson.mjs` 검증기 (실패하면 재생성) 에 연결.
3. 자동 보정 추가: 마름모 라벨 괄호, `--&gt;`, `SubGraph`. 남은 46개와 배치 단계 오류 1개는 손으로 수정.

## 확인

headless Chrome 에서 `mermaid.render()` 로 전 블록을 그림: 수정 전 142개 실패 → 수정 후 0개.
파서 검사가 놓친 것은 1개 (subgraph 가 같은 id 의 노드를 품어 배치에서 순환) — 검사에 추가했다.

## 예방

- **검증기는 실제 소비자(파서·컴파일러)를 불러야 한다.** 정규식은 자동 보정용으로만 쓰고 합격 판정은 맡기지 않는다.
- 배치 단계에서만 나는 다른 오류는 여전히 놓칠 수 있다. mermaid 버전을 올릴 때는 브라우저 렌더로 한 번 더 확인한다.
