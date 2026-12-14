# [llm-generation] 본문 중도 잘림 (열린 코드 펜스) — MDX 컴파일 통과 결함

**날짜**: 2026-12-14 (cycle 1669)
**발생 파일**: `scripts/generate-lesson.mjs` (scout / gap-pull 공통 생성 경로), `scripts/lib/gemini-client.mjs`
**재발 여부**: 재발 — "구조 결함이 표면 validator 를 통과" 3번째 (2026-04-20 post-gen-validation → 2026-12-10 collapsed-body → 본 건). 활성 77건 (2026-04 ~ 12-12, scout 42 / gap-pull 36).

## 문제

본문이 줄 중간에서 끊긴 entry 누적. 예: Mermaid 블록 `A[` 에서 끝, Python f-string `f` 에서 끝. 대부분 `## 트레이드오프` / `## 실전 체크리스트` 섹션 도달 전 절단 (73/77).

auto-ingest PR 브랜치 원본도 같은 줄 수 → 구출/머지 과정이 아니라 **생성 단계** 결함 (cycle 1626 구출 커밋 의심은 기각).

부수 유형 4건: 본문은 완결인데 끝에 짝 없는 ``` 한 줄 (모델이 응답을 코드 펜스로 감싸려다 남긴 흔적).

## 원인

1. CommonMark 는 닫히지 않은 펜스를 "문서 끝까지 코드" 로 허용 → `validateMdxContent` (MDX 컴파일) 통과.
2. validator 는 `body.includes("```")` 로 존재만 검사.
3. `generateStructured` 가 응답의 `finishReason` 을 보지 않음 — 중단된 응답도 파싱만 되면 채택.

## 해결

- `mdx-validate.mjs` `detectTruncatedBody(body)` — 펜스 상태 추적 (같은 문자 + 여는 길이 이상 + info string 없음일 때만 닫힘, ````md 안 ``` 중첩 오탐 차단). 끝에 열린 펜스 = 결함.
- `generate-lesson.mjs` validator 에 추가 (retry 시 에러 주입, 3회 실패 → throw).
- `gemini-client.mjs` — `finishReason !== "STOP"` 응답은 throw → 기존 retry/key fallback 경로.
- `lint-content.mjs` Malformed Body 에 포함 (`--strict` 실패 조건).
- 기존 데이터: 열린 펜스를 포함한 마지막 미완 섹션만 제거 67건 (잘린 뒤 남은 본문 ≥ 500자 + 헤딩 1개+ — 생성 하한과 동일 기준), 끝의 짝 없는 펜스 한 줄 제거 4건, 잔존 부족 10건 archived (description 에 "본문 잘림" 표기, inbound 는 `--fix-archived-links` 로 재배선). report 1건은 python 블록 안 ```markdown 중첩 → 바깥 펜스 4백틱.

## 교훈

"컴파일 통과" 는 "완결" 이 아니다. LLM 출력 검증은 형식 (파싱/컴파일) 외에 **완결성 신호** (finishReason, 펜스 균형, 필수 섹션) 를 별도 축으로 본다. 3번째 같은 계열 재발 — 새 구조 결함 유형은 생성 validator 와 lint 를 한 커밋에 같이 넣어야 기존 누적분이 보인다 (본 건은 lint 부재로 8개월 누적).
