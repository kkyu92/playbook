# [llm-generation] 본문 줄바꿈 소실 + 중첩 헤딩 — 표면 validator 통과 결함

**날짜**: 2026-12-10 (cycle 1632)
**발생 파일**: `scripts/generate-lesson.mjs` (scout / gap-pull 공통 생성 경로)
**관련 커밋**: `e6e220ce` — 생성 루프 차단 + lint 가드 + 데이터 정리
**재발 여부**: 재발 — 줄바꿈 소실 12건 (2026-05-11 ~ 11-01, scout 6 / gap-pull 6), 중첩 헤딩 19건.

## 문제

1. **줄바꿈 소실**: Gemini 가 structured output 의 `body` 문자열을 개행 없이 반환. `"...입니다.## 자기 수정메커니즘..."` 처럼 헤딩·코드 펜스·Mermaid 가 한 줄로 뭉침. 파일은 20줄 남짓 (cycle 1630 은 이를 "19L stub" 으로 오인).
2. **중첩 헤딩**: prompt 가 `"## 트레이드오프" 섹션` 리터럴을 지시 → LLM 이 `### ## 트레이드오프` 또는 `**## 실전 체크리스트**` 로 감쌈. h3 텍스트 `## 트레이드오프` 로 렌더.

둘 다 MDX 컴파일은 통과 (validate-content / CI green) → 6개월간 silent 누적.

## 원인

validator 가 `body.includes("## ")` / `includes("```")` 로 **존재만** 검사. 구조 (헤딩이 줄 시작에 있는가) 는 검사하지 않음. 2026-04-20 post-gen-validation 루프의 "표면 통과 ≠ 실제 건강" 교훈이 구조 축에서 재발.

## 해결

- `scripts/lib/mdx-validate.mjs`
  - `detectCollapsedBody(body)` — 정상 fenced code + 인라인 코드 제거 후, 공백/`#`/`*` 아닌 문자 바로 뒤 `#{2,4} ` 가 2회+ 이면 결함. (`### ## X`, `**## X**` 는 별개 결함이라 제외)
  - `normalizeNestedHeadings(body)` — 코드 블록 밖 `^#{1,4} (#{2,4} .+)$` / `^\*\*(#{2,4} [^*]+)\*\*$` → 안쪽 헤딩만 남김 (결정적 autoFix).
- `generate-lesson.mjs` — 중첩 헤딩 autoFixer + 줄바꿈 소실 validator (retry 시 에러 주입, 3회 실패 → throw = fail-loud).
- `lint-content.mjs` — `Malformed Body` 섹션, `--strict` 포함. journal (append-only) / archived 제외.
- 기존 데이터: 중첩 헤딩 19 파일 정규화, 줄바꿈 소실 draft 10건 archived (복구 불가 — 코드 펜스 경계 추정 불가).

## 교훈

- **존재 검사 → 구조 검사**. `includes(X)` validator 는 X 의 위치·형태가 깨져도 통과한다.
- prompt 에 마크다운 리터럴 (`"## 섹션명"`) 을 넣으면 LLM 이 그것을 내용으로 감쌀 수 있음 → autoFix 로 흡수.
- 오탐 튜닝은 위키 전체 스캔으로: 1차 regex 가 31건 (이중헤딩 18 + 볼드 1 포함) → 문자 클래스 조정 후 정확히 12건.
