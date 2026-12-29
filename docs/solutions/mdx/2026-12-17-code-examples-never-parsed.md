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

## 후속 (cycle 1752) — 문법은 맞지만 호출하면 404 인 예제

파서를 통과한 예제도 실행되지 않을 수 있다. 활성 글 59개가 종료된 모델 ID(`claude-3-*`, `gemini-pro`, `gemini-1.5-*`, `gpt-3.5-turbo`, `gpt-4-turbo`)나 지어낸 ID(`claude-5-fable`)를 부르고 있었다.

- **원인**: 생성 모델이 학습 시점의 ID 를 쓰고, 그 ID 가 살아 있는지 보는 단계가 없었다.
- **ID 만 바꾸면 안 된다**: 현행 Claude 는 thinking 블록이 먼저 올 수 있어 `content[0].text` 가 실패하고, `temperature` 는 400 이며, `max_tokens` 에 thinking 토큰이 포함된다. 도구 호출 턴은 `content` 전체를 돌려보내야 한다.
- **차단**: `scripts/lib/retired-models.mjs` — 생성기(종료 예정 모델 포함)와 vitest(이미 종료된 모델만)에서 검사. 날짜로 자동 실패하게 하지 않은 이유는 코드 변경 없이 CI 가 깨지는 날을 만들지 않기 위해서다.
- **목록은 손으로 갱신한다**: 공급자 종료 공지를 자동으로 읽지 않는다. `gpt-4o`·`gpt-4.1` 계열(2027-01-14)은 cycle 1759 에 교체했고, 종료 예고 목록도 활성 글 검사에 포함된다.
  - **손 목록은 두 방향으로 낡는다** (cycle 2009): 종료 목록만이 아니라 '현행' 목록(`CURRENT_MODEL_IDS`, 대체 ID)도 낡는다. 12-17 에 적은 현행 Claude 가 9일 뒤 한 세대 전(opus·sonnet 5-6 출시)이 됐고, 임베딩은 처음부터 목록에 없어 종료된 `text-embedding-004` 를 쓴 글이 '현행 모델 사용' 주석을 달고 통과했다. 대조 방법: Claude 는 model-deprecations 표, Gemini 는 `models.list` + `embedContent` 실호출. 같은 예제의 `response.embedding.values` 도 SDK 에 없는 속성이었다 (`embeddings[0].values`) — ID 검사로는 못 잡으니 고칠 때 실행한다.
  - **종료 목록도 공지 주기를 못 따라간다** (cycle 2010): OpenAI deprecations 표와 대조하니 2026-07~12 종료분(`gpt-5`·`gpt-5-mini/nano/pro`·`dall-e-*`·`gpt-image-1*`·`text-moderation-*`·실시간/오디오 preview 등)과 2027-01~04 종료 예정분(`tts-1` 1/6, `gpt-realtime`·`gpt-audio` 1/20, `whisper-1` 2/26)이 빠져 있었다 (활성 글 영향 0, 생성기 방어). 대안이 여럿인 규칙은 `rule()` 이 body 를 `(?:…)` 로 묶어야 앞뒤 경계가 모든 대안에 붙는다.
- **확인 방법**: 공식 SDK + 요청 형식을 검사하는 로컬 서버로 예제를 실행. 파서와 ID 검사로는 안 잡히는 잘못된 `role`·누락된 `tool_result` 는 호출부를 읽으면서 고쳤다.

## 후속 (cycle 1753) — 파싱은 되지만 실행하면 죽거나 결과가 틀린 예제

활성 글의 python 블록 493개 중 표준 라이브러리만 쓰는 298개를 샌드박스(네트워크 차단, 임시 폴더에만 쓰기)에서 실행했다. 258개 정상 종료, 40개 실패. 고친 뒤 26개가 남는데, 앞 블록에서 이어지는 조각·입력 대기·의도한 긴 대기·외부 도구라 고치지 않았다. 코드를 읽다 찾은 것까지 합쳐 글 20개를 고쳤다.

- **죽는 것**: import 누락, `null`, 추가 모드로 연 파일 읽기, Python 3.14 부터 예외를 내는 `asyncio.get_event_loop()`, 빈 `__dict__` 에서 메서드 찾기.
- **돌아가지만 틀린 것** (실행만으로는 안 잡힘): 히트율 계산이 미스를 두 번 셈, 비용 주석이 함수 결과와 다름, 조건을 지정하지 않은 테스트가 항상 실패, `find -name "*.test.(js|ts)"` 와 `grep -w 'expect('` 가 항상 빈 결과.
- **차단**: `code-syntax.mjs` 가 import 누락과 `null`/`true`/`false` 를 잡는다. 추가하자마자 실행 측정에서 빠졌던 글 2개를 더 찾았다. 정의 안 된 이름 전체를 막지 않는 이유는 일부러 줄인 조각이 많아서다.
- **남은 것**: 외부 라이브러리를 쓰는 195개는 실행하지 않았다. 정상 종료한 258개의 출력이 맞는지도 보지 않았다.

## 후속 (cycle 1759) — 종료 예고 모델 교체와 SDK 에서 사라진 호출

`gpt-4o` 계열을 부르던 활성 글을 공식 대체 모델 `gpt-6-luna` 로 바꾸면서, 바꾼 예제를 요청 형식을 검사하는 로컬 모의 서버로 실행했다.

- **ID 만 바꾸면 안 된다 (OpenAI)**: `gpt-6-luna` 는 추론이 기본 `medium` 이라 작은 출력 한도는 추론 토큰으로 소진될 수 있다. Chat Completions 의 도구 호출은 `reasoning_effort="none"` 일 때만 된다. `max_tokens` 는 폐기 예정 → `max_completion_tokens`. `tiktoken.encoding_for_model` 은 이 ID 를 몰라 KeyError.
- **LangChain 은 경로가 다르다**: `langchain-openai` 1.8.10 은 이 모델에 도구를 묶으면 Responses API 로 보낸다. 문서만 읽고 쓴 첫 수정은 모의 서버에서 틀린 것으로 드러났다.
- **기본값도 종료된 모델이다**: LangChain `OpenAI()` 는 `gpt-3.5-turbo-instruct`, `ChatOpenAI()` 는 `gpt-3.5-turbo`. ID 가 코드에 없어 ID 검사로는 안 잡힌다.
- **사라진 SDK**: `langchain.text_splitter`·`chains`·`agents.AgentExecutor`·`hub` 등은 LangChain 1.x 에서 import 실패. 원래부터 없던 것도 있었다 (`tenacity.RetriableError`, `with CircuitBreaker:`, 실행 중 fixture 직접 호출).
- **차단**: `retired-models.mjs` 의 `REMOVED_APIS`. 생성기와 vitest 가 함께 쓴다.
- **남은 것**: 실제 OpenAI API 로는 호출하지 않았다. 본문·도표의 "GPT-4o" 이름은 이력일 수 있어 코드와 짝인 곳만 바꿨다. 보관 글은 그대로다.
