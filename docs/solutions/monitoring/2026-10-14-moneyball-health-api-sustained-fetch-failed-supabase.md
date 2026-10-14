# [monitoring] moneyballscore `/api/health` — `leagues`/`pipeline_runs` select 만 15h+ 지속 `TypeError: fetch failed`

**날짜**: 2026-10-14
**발생 파일**: `kkyu92/moneyballscore` — `/api/health` 라우트의 `health.leagues` / `health.pipeline_runs` select 호출부
**관련 PR/커밋**: hub issue #4617(health-alert), #4626(heartbeat-stale), #4632(deploy-drift-alert) — 전부 동일 근본 증상 fan-out
**재발 여부**: `docs/solutions/monitoring/2026-07-23-supabase-cloudflare-gateway-timeout-sentry-noise.md` 와 증상 가족(Supabase select 실패) 은 같지만 **에러 시그니처가 다른 신규 sub-pattern** — 합계 2건째

## 문제

2026-10-14 07:47 KST 부터 (최소) 23:23 KST 까지 15h+ 동안 `health-alert` / `deploy-drift-alert` / `heartbeat-stale` 3개 cron 워크플로가 전부 반복 실패 (각 ~1-2h 주기, 매 실행 실패 — 1회도 성공 없음). 실시간 확인(`curl https://moneyballscore.vercel.app/api/health`):

```json
{"status":"unhealthy","overall":"fail","checks":{
  "supabase":{"status":"error","detail":"health.leagues select failed: TypeError: fetch failed"},
  "pipeline":{"status":"error","detail":"health.pipeline_runs select failed: TypeError: fetch failed"},
  "kbo_api":{"status":"ok","detail":"HTTP 200"},
  "deploy_alias":{"status":"ok","detail":"1fee35a"}
}}
```

**핵심 구분점 (vs 기존 2026-07-23 패턴)**:
- 기존 패턴 = `select failed: <!DOCTYPE html>...` (Cloudflare/Supabase 게이트웨이가 HTML 에러 페이지 반환) — 502/522, 수 분~수십 분 내 자연 해소, 2개월간 4건
- 본 패턴 = `TypeError: fetch failed` (fetch 자체가 네트워크 레벨에서 throw — HTTP 응답조차 못 받음), **15h+ 연속 미해소**, `kbo_api`/`deploy_alias` 체크는 동시에 정상 — 전체 Supabase 장애가 아니라 **이 2개 쿼리만** 특정적으로 실패

**일반 사용자 영향 없음 확인**: 홈페이지(`/`)·`/mlb` 페이지 200 정상, `runtime-error-alert` 전부 success — 즉 일반 페이지 렌더 경로는 이 테이블/스키마를 안 쓰거나 캐시 폴백으로 가려짐. 오직 `/api/health` 전용 쿼리만 영향.

## 원인

**미확정** — hub 세션은 moneyballscore 저장소 코드/Supabase 프로젝트 대시보드 접근 권한이 없어 직접 진단 불가. 유력 가설 (우선순위순):

1. `health` schema 전용 PostgREST 스키마 노출 설정이 최근 Supabase 프로젝트 설정 변경으로 막혔을 가능성 (`leagues`/`pipeline_runs` 둘 다 `health.` prefix 공통)
2. Supabase 프로젝트의 connection pooler 한도 초과로 이 2개 쿼리 경로만 지속 타임아웃 (다른 쿼리는 다른 커넥션/캐시 경로 사용 중일 가능성)
3. 해당 2개 쿼리에서만 쓰는 전용 service-role 클라이언트의 URL/키 구성 오류 (일반 쿼리는 다른 클라이언트 인스턴스 사용 추정)

## 해결

**미해결 — moneyballscore 저장소 코드 변경 필요 (hub 쓰기 권한 밖)**. hub 가 할 수 있는 것:
- 본 solution 문서로 "2번째 fan-out incident 아님, 신규 증상" 임을 기록 (향후 3번째 발생 시 `_compiled-truth.md` 승격 검토)
- TODOS.md P1 carry-over — moneyballscore 자체 develop-cycle (cycle 2189+ 확인됨, 자율 운영 중) 이 다음 사이클에 자체 CI 실패로 포착할 가능성 높음. 15h+ 미해결이면 사용자가 Supabase 대시보드(`health` schema 노출 여부 / connection pool 사용량) 직접 확인 권장
- 3개 inbound issue 는 **닫지 않음** — 미해결 상태이고 `incident-auto-close.yml` 이 moneyballscore main 에 fix 커밋 머지 + 3일 grace 경과 시 자동 처리하도록 이미 설계되어 있음 (본 솔루션 문서를 참조 comment 로 남겨 중복 조사 비용만 절감)

## 사전 탐지 방법

- `/api/health` 응답의 `checks.supabase.detail` / `checks.pipeline.detail` 에서 `TypeError: fetch failed` (네트워크 레벨) vs `select failed: <!DOCTYPE html>` (게이트웨이 HTML) 문자열로 즉시 구분 — 전자는 단일 쿼리 경로 문제, 후자는 광역 게이트웨이 블립
- `gh run list --repo kkyu92/moneyballscore --workflow=health-alert` 연속 실패 횟수로 blip(1-2회) vs sustained(5회+) 구분

## 체크리스트

- [ ] 신규 health-alert inbound 발생 시 `detail` 필드로 본 문서(TypeError: fetch failed) vs 2026-07-23 문서(HTML 게이트웨이) 먼저 구분 후 대응
- [ ] 동일 `TypeError: fetch failed` 증상 3번째 발생 시 `_compiled-truth.md` 작성 + moneyballscore 쪽 코드 승격(공용 클라이언트 통합 등) 검토 요청
- [ ] hub 는 moneyballscore 코드를 직접 수정하지 않음 — R6 성격 경계 (별도 저장소, 별도 자율 develop-cycle 소유)

## 관련

- 다른 solution: `docs/solutions/monitoring/2026-07-23-supabase-cloudflare-gateway-timeout-sentry-noise.md` (증상 가족이지만 에러 시그니처 다름)
- Wiki entry: [agentic-worker-3layer-silent-drift-alert-coverage-architecture](/wiki/infrastructure/agentic-worker-3layer-silent-drift-alert-coverage-architecture) (본 3개 alert 가 설계대로 fan-out 한 실사례 — 알람 아키텍처 자체는 정상 작동 확인)
- 원본 이슈: #4617, #4626, #4632
