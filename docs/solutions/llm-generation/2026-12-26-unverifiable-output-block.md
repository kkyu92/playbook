# [llm-generation] 실행해 볼 수 없는 예제에 붙은 지어낸 출력 블록

**날짜**: 2026-12-26 (cycle 1915)
**발생 파일**: `scripts/generate-lesson.mjs` (gap-pull · scout · manual 공용 생성 경로)
**관련 커밋**: cycle 1915 fix — `findUnverifiableOutputs` 추가 + 생성 검사 연결 + 프롬프트 규칙
**재발 여부**: 재발 3회 (1916: js·jsx) — 생성 글 실물 대조 중 PySpark 예제를 직접 실행해 보고서야 발견 (1914 · 1915)

## 문제

- 1914 `apache-spark-llm-log-anonymization-masking-pipeline`: 출력 표가 실제 `show()` 결과와 다름 (마스킹 결과까지 지어냄)
- 1915 `delta-lake-llm-dataset-time-travel-versioning`: 코드는 `pip install delta-spark` 환경에서 첫 `save()` 부터 `DATA_SOURCE_NOT_FOUND: delta` 로 실패하고, 고쳐도 `update(set={"status": "verified"})` 가 `UNRESOLVED_COLUMN` 으로 실패한다. 그런데 글에는 두 버전이 정상 조회된 표가 붙어 있었다 (열 너비도 안 맞음)

문법 검사·패키지 존재 확인·MDX 컴파일 전부 통과.

## 원인

`example-run.mjs` 는 안전한 표준 모듈만 실행 대조하고, 그 밖의 import 는 `skipped` 로 조용히 넘긴다. 생성 모델은 아무것도 실행하지 않으므로 이 경우 출력 블록은 검증 안 된 추측인데, 생성 검사는 그것을 통과시켰다. 오히려 "출력 블록을 붙여라" 는 프롬프트 규칙이 외부 패키지 예제에도 출력을 붙이도록 부추겼다.

## 해결

- `findUnverifiableOutputs(run)` — `skipped` 중 사유가 `import ...` 인 쌍 (= 출력 블록이 있는데 실행 대조를 못 한 예제). 시간·난수로 출력이 흔들려 건너뛴 경우는 실제로 돌려 본 것이라 제외
- `generate-lesson` 검사에 연결 → "검증 안 된 출력은 지워라" 로 재생성
- 프롬프트: 외부 패키지나 os·subprocess·sqlite3 처럼 실행 대조를 안 하는 모듈의 예제에는 출력 블록을 붙이지 않는다
- `unicodedata` 를 실행 허용 목록에 추가 (순수 함수 모듈 — 기존 글 1편이 대조 대상으로 들어옴, 불일치 0)

실측: 활성 글 python 포함 358편 중 출력 블록이 붙었는데 import 로 건너뛴 쌍 11개 (기존 글은 lint 대상 아님 — 생성 때만 막는다).

## 사전 탐지 방법

```bash
npx vitest run scripts/__tests__/example-run.test.mjs
```

PySpark 예제를 손으로 돌릴 때 (이 장비 기준): 임시 venv 에 `delta-spark`/`pyspark` 설치 → macOS 키체인 인증서로 PKCS12 truststore 를 만들어 `JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStore=...` (사내 TLS 가로채기로 Maven 다운로드 실패), `SPARK_LOCAL_IP=127.0.0.1` (사내 IP 로 자기 자신에 붙다 `Too large frame`).

## 교훈

- 검사가 "건너뜀" 으로 처리하는 범위는 검증 안 된 채 통과하는 범위다. 건너뛴 대상이 사용자에게 보이는 주장(출력)을 담고 있으면 그 주장을 없애게 해야 한다.
- 출력 블록은 실행이 증명할 때만 쓴다 — 생성 모델이 예상 출력을 적는 것은 검증 가능한 범위 안에서만 신호다.

## 확장 (cycle 1916) — python 이 아닌 언어

1915 의 검사는 python 만 봤다. js·ts·jsx 등은 아예 실행하지 않으므로 출력 블록이 붙으면 전부 추측인데도 통과했다.

- 활성 글에서 python 외 언어 예제 + 바로 뒤 출력 블록(코드가 무언가를 출력) 쌍은 5개, 전부 scout 생성 글. 4개는 1783·1784 에서 이미 실제 실행으로 교체됐고, 남은 1개 `project-ops/react-doctor-ai-code-validation-pipeline` 은 react-doctor 진단 보고서를 지어 붙였다 — 실제 `npx react-doctor@0.9.23` 은 60/100·경고 2건이 아니라 77/100·`no-derived-state` 1건
- `findUncheckedLanguageOutputs(body)` 추가 → `generate-lesson` 검사에서 재생성. bash·sh 는 제외 (설치 로그처럼 사람이 붙인 출력이 흔함). 출력 호출(`console.log`·`println`·`fmt.Print` 등)이 없는 코드 뒤 블록은 체크리스트라 제외 — 손으로 쓴 글의 TS 뒤 체크리스트 5건이 이 조건으로 빠진다
- 프롬프트: python 외 언어 예제와 CLI 도구 실행 결과에도 출력 블록을 붙이지 않는다
