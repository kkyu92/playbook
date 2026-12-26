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

## 재발 — 반대 방향: 정상 다이어그램을 거부 (cycle 1786, 1787)

파서를 붙인 뒤에도 정규식 검사가 합격 판정에 남아 있어, 이번엔 **파서가 받는 글을 정규식이 버렸다.**

- 1786: `subgraph MainThread [Main UI Thread]` (따옴표 없는 대괄호 제목) 을 거부 → gap-pull 글 1편 폐기 (#6222)
- 1787: flowchart 용 괄호 검사가 sequenceDiagram 메시지·Note, gantt 작업명, timeline, stateDiagram 텍스트에도 적용돼
  5종을 거부. 생성 검증은 정규식 오류 하나로 재시도를 소진하므로 이런 다이어그램이 든 글은 통과할 수 없었다.

대조 방법: 입력 19개를 정규식 검사와 `parseMermaid` 에 함께 넣고 `정규식 거부 + 파서 통과` 조합을 찾는다.
1787 에서 2~4번 검사를 flowchart 에만 적용했다. 남은 정규식 오류 메시지는 LLM 재시도에 수정 방법을 알려 주는 용도다.
정규식 오류가 새로 거부를 일으키면 먼저 파서 판정과 같은지 확인한다.

## 재발 — 파서도 못 보는 그리기 단계 오류 (cycle 1940)

`mermaid.parse` 는 구문만 본다. gantt 날짜(`2024-13-45`)는 그릴 때 작업 목록을 만들며 해석해서, 파서를 통과하고
화면에서만 `Invalid date` 로 깨졌다. 위키에 gantt 가 아직 0개라 화면 피해는 없었지만 글 생성 검증이 같은 검사기를 쓴다.

대조 방법: 블록 전체를 headless Chrome 에서 실제 `mermaid.render` 로 그려 `parseMermaid` 판정과 비교
(756블록 일치), 이어서 구문은 맞고 배치에서 던질 만한 입력 20개를 양쪽에 넣었다 — 어긋난 것은 gantt 날짜 1건.
`parseMermaid` 가 gantt 면 `diagram.db.getTasks()` 를 불러 같은 해석을 한다.
