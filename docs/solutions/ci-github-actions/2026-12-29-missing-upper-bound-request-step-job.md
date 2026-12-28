# [ci-github-actions] 요청·단계·job 에 상한이 없어 무응답 하나가 바깥 제한을 통째로 먹음

**날짜**: 2026-12-29 (cycle 1979 기록, 발견·수정은 cycle 1975~1978)
**발생 파일**: `scripts/lib/gemini-client.mjs`, `.github/workflows/daily-ingest-geeknews.yml`, `gemini-key-health.yml`, `smoke-test-gemini-keys.yml`, 그 외 job 제한 없던 워크플로 12개
**관련 커밋**: `a3b09a8c` (1975), `d0f8d422` (1976), `6faa575f` (1977), `9211a65a` (1978)
**재발 여부**: 4회 연속 — 같은 형태가 층마다 한 번씩 (SDK 호출 → 셸 curl → 단계 → job)

## 문제

실패 신호는 한 번도 없었다. 네 번 모두 실물 대조(성공으로 표시된 자동화를 직접 깨진 입력으로 돌려 보기)로 찾았다.

| 층 | 상한 없던 것 | 무응답 시 실제로 걸리는 시간 |
|---|---|---|
| 재시도 | Gemini 503 을 키 3개에 다 돌림 (모델 과부하라 키 전환 무의미) | 호출 1번 660s |
| SDK 요청 | `generateContent` 에 signal 없음 | Node fetch 헤더 대기 300s × 5회 + backoff = 키당 약 29분 (scout 단계 제한 15분 초과) |
| 셸 curl | `--max-time` 없음 | job 기본 360분 |
| 단계 | `continue-on-error` 단계에 `timeout-minutes` 없음 | 45분 job 제한을 넘기면 PR 생성·실패 알림 단계까지 잘림 |
| job | 12개 job 에 `timeout-minutes` 없음 | 360분. auto-ingest 는 concurrency `cancel-in-progress: false` 라 같은 그룹(lesson-queue) 다음 실행도 6시간 대기, 대기열 1개 초과분은 취소 |

## 원인

1. **기본값이 "무한" 또는 "아주 김"** — curl 은 제한 없음, GitHub job 은 360분, Node fetch 는 헤더 대기 300s, SDK 는 재시도까지 곱한다. 안쪽에 상한을 안 두면 바깥 제한이 실제 상한이 된다.
2. **바깥 제한에 걸리면 알림이 사라진다** — job 제한 초과는 "취소" 로 끝나 `if: failure()` 단계가 돌지 않는다. 단계가 늦게 끝나면 뒤 단계(PR 생성·이슈)가 잘린다. 즉 상한 부재는 "느림" 이 아니라 "조용한 누락" 이 된다.
3. **상한을 넣으면 실패 경로가 새로 생긴다** — curl 에 `--max-time` 만 넣으면 시간 초과가 exit≠0 → `bash -e` 가 첫 키에서 단계를 끊는다 (1977). 상한과 실패 처리(`|| true` + `000` 분류)를 같이 넣어야 한다.

`gh` CLI 는 호출당 60초에서 끊긴다 (gh 2.108, 응답 없는 프록시로 실측 — 1978). 이것만 예외.

## 해결

- 재시도: 5xx 는 "server" 로 분류해 키 전환 없이 그 키에서 5회·220s 후 포기. 429 만 키 전환
- SDK: `AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS)` (기본 120s, 실측 최대 38s 의 약 3배). SDK `requestOptions.timeout` 은 내부 타이머를 안 풀어 프로세스 종료를 늦추므로 쓰지 않음. 상한 초과 2회면 그 호출 포기 (최악 250s)
- curl: `--connect-timeout 10 --max-time 60` + `|| true` + 기본 코드 `000` = 네트워크 문제로 분류, 나머지 키 계속
- 단계·job: 모든 job 에 `timeout-minutes` (실측 최대 소요 대비 여유를 두고 5~45분). 실패 알림 단계가 있는 job 은 run 단계마다 제한, 그 합 < job 제한

## 사전 탐지 방법

자동 게이트 4개 (전부 vitest, `batch-push.sh` 가 push 전에 실행):

| 검사 | 범위 |
|---|---|
| `scripts/__tests__/job-timeout.test.mjs` | 모든 워크플로 job 의 `timeout-minutes` + 실패 알림 job 의 단계 제한 합 < job 제한 |
| `scripts/__tests__/continue-on-error-timeout.test.mjs` | 모든 `continue-on-error` 단계의 `timeout-minutes`, 합 < job 제한 |
| `scripts/__tests__/gemini-key-workflows.test.mjs` | Gemini 키 점검 두 워크플로의 모든 curl `--max-time` + 접속 실패 흉내 가짜 curl 로 실행 |
| `scripts/__tests__/gemini-client.test.mjs` | SDK 호출 signal 전달, 5xx 분류, 상한 초과 포기 |

게이트 밖 (2026-12-29 grep):
- curl `--max-time` 검사는 Gemini 두 워크플로만 본다. 지금 다른 워크플로에 curl 은 없다 — 새로 생기면 검사가 안 본다
- 서버 코드 `fetch`: `src/lib/github.ts` (관리자 저장, 30s) 와 `src/lib/github-projects.ts` (관제탑, 10s) 는 cycle 1980 에 상한 추가 — 응답 없는 서버에서 20s 넘게 대기, 저장 화면은 Vercel 300s 뒤 504 텍스트를 `res.json()` 이 못 읽어 `Unexpected token` 을 보여 주던 구조. 게이트 `tests/github-timeout.test.ts` (accept 만 하는 실제 서버). 쓰기 시간 초과는 반영됐을 수도 있어 500 이 아니라 504 "새로고침 후 확인" 안내. 다른 서버 `fetch` 가 새로 생기면 이 검사는 안 본다

손으로 재현하는 법: 응답하지 않는 로컬 서버(`nc -l` 또는 accept 만 하는 node 서버)로 대상 주소를 바꿔 실제 코드를 돌리고, 끝나는 시간과 뒤 단계(결과 출력·알림)가 실행되는지 본다.

## 체크리스트

- [ ] 새 job 에 `timeout-minutes` (없으면 게이트가 막음)
- [ ] 외부 호출마다 안쪽 상한 — curl `--max-time`, fetch `signal`, SDK 는 signal + 재시도 횟수까지 곱해서 계산
- [ ] 상한 초과가 실패 경로가 될 때 `bash -e`·뒤 단계가 어떻게 되는지 (상한과 실패 처리를 한 쌍으로)
- [ ] 실패 알림이 있으면 바깥 제한(job)이 먼저 닿지 않는지 — 닿으면 취소라 알림 없음
- [ ] 재시도: 실패 종류마다 다른 키·다른 모델로 바꾸는 게 의미 있는지 (5xx 는 무의미)

## 관련

- 위키: `content/harness-engineering/llm-api-performance-optimization-patterns` ("SDK 의 timeout 은 전체 시간 상한이 아니다")
- 같은 카테고리: [#18 월 1회 실패 45일 모름](2026-12-17-monthly-workflow-failed-unnoticed-issue-body-limit.md) — 이쪽은 "실패해도 아무도 안 봄", 이 문서는 "실패조차 안 되고 매달림"
- 메모리: `feedback_artifact_first_diagnosis.md` (표면 success 대신 실물)
