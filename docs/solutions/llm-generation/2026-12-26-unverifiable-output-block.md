# [llm-generation] 실행해 볼 수 없는 예제에 붙은 지어낸 출력 블록

**날짜**: 2026-12-26 (cycle 1915)
**발생 파일**: `scripts/generate-lesson.mjs` (gap-pull · scout · manual 공용 생성 경로)
**관련 커밋**: cycle 1915 fix — `findUnverifiableOutputs` 추가 + 생성 검사 연결 + 프롬프트 규칙
**재발 여부**: 재발 2회 — 생성 글 실물 대조 중 PySpark 예제를 직접 실행해 보고서야 발견 (1914 · 1915)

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
