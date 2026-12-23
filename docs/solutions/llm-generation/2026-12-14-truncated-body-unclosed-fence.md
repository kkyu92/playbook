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

## 원인 정정과 근본 수정 (2026-12-18, cycle 1766)

위 "원인" 은 잘린 글이 **통과한** 이유였고, **잘리는** 이유는 따로 있었다. 12-14 이후에도 생성이 첫 코드 펜스에서 끊겨 재시도와 폐기가 이어졌다.

- **원문 증거**: 응답이 ```` ```mermaid\ngraph TD\n    A["} ```` 로 끝나고 `finishReason=STOP`. JSON 강제 출력(`responseSchema`)에서 모델이 코드의 `"` 를 이스케이프하지 않으면 그 자리에서 `body` 문자열이 닫힌다. 토큰 한도와 무관해 finishReason 검사에 안 걸린다.
- **과거 데이터와 일치**: 열린 펜스로 끝난 79건 중 61건이 `A[`, `print(f`, `{` 처럼 바로 다음 글자가 따옴표인 자리에서 끊겼고, 나머지 18건 중 10여 건도 `subgraph`, `if`, `E --` 로 같은 모양이다.
- **수정**: `scripts/lib/entry-response.mjs` — 메타만 JSON 으로, 본문은 `===BODY===` 와 `===END===` 사이의 원문 마크다운으로 받는다. `===END===` 가 없으면 잘린 응답으로 거부한다.
- **실측**: 실제 프롬프트로 이전 방식은 응답 4개 중 2개가 잘림, 바꾼 뒤 4개 중 0개 (전부 첫 시도 통과). 표본이 작으니 일일 수집 로그의 "본문 잘림" 건수로 계속 확인한다.

**교훈**: 코드가 들어가는 긴 글은 JSON 문자열 필드로 받지 않는다. 구조화 출력은 짧은 메타데이터에만 쓴다. 재시도 지시("끝까지 완성할 것")를 줘도 같은 실패가 반복되면 프롬프트가 아니라 전달 형식을 의심하고, 검사기가 잡은 결과 대신 모델 응답 원문의 마지막 글자를 본다.

## 복구가 남긴 잔여 (2026-12-24, cycle 1879)

1669 복구는 미완 소절만 잘라내고 "남은 본문 500자+ · 헤딩 1개+" 면 살렸다. 500자는 생성 검사의 하한을 그대로 가져온 값이라 "글로서 완결" 을 뜻하지 않았다.

- **실측**: 활성 생성 글(scout / gap-pull) 중 생성기 필수 소절(`트레이드오프` · `실전 체크리스트`) 이 둘 다 없는 글 45건, 그중 37건이 1669 커밋이 손댄 글. 7건은 도입부 + 첫 소절뿐인 1~2KB 글 (예: 제목은 "안전 게이트 & 컨트롤 룸" 인데 게이트 정의 한 문단에서 끝남).
- **왜 안 보였나**: 마지막 문장이 끝나 있어 `detectTruncatedBody` 를 통과. Grave Candidates 에는 1건만 잡혔다 — 나머지는 다른 글이 연결하고 있었다 (inbound > 0).
- **조치**: 1~2KB 7건 archived (대신할 글이 있으면 "중복 — <slug> 로 통합" 표기 → `--fix-archived-links` 로 연결 14곳 재배선). lint 에 `Truncated Remnant` 추가 — 생성 글 · confidence 1 · 두 소절 모두 없음, 짧은 순 (`scripts/lib/wiki-grave.mjs` `findTruncatedRemnants`). 남은 35건은 curate 대기열.

**교훈**: 복구 기준을 생성 검사의 하한에서 가져오지 않는다. 하한은 "명백히 망가진 것" 을 거르는 값이고, 복구는 "제목이 약속한 내용이 남았나" 를 봐야 한다. 복구로 살린 집합은 그 뒤에도 볼 수 있게 검사를 남긴다.
