# [monitoring] moneyballscore Vercel 프로덕션 전체 — HTTP 402 `DEPLOYMENT_DISABLED` (결제 문제)

**날짜**: 2026-10-27 ~ (진행 중, cycle 1598 기준 2026-10-28 08:23 KST 에도 미해소)
**발생 범위**: `moneyballscore.vercel.app` 전체 (루트 `/`, `/api/health`, `/api/version` 전부 동일 증상)
**관련 PR/커밋**: hub inbound issue #5184, #5186, #5187, #5233, #5234, #5235, #5236 — 전부 동일 근본 원인 fan-out
**재발 여부**: 신규 증상 — `2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md` (`TypeError: fetch failed`, Supabase 쿼리 레벨 장애) 와 에러 시그니처 전혀 다름. 이번 건은 **Vercel 플랫폼 레벨에서 배포 자체를 차단**.

## 문제

2026-10-27 13:22 KST 경부터 moneyballscore 의 `health-alert` / `deploy-drift-alert` / `runtime-error-alert` / `heartbeat-stale` 4개 cron 워크플로가 전부 반복 실패. hub 세션이 직접 실시간 확인:

```
$ curl https://moneyballscore.vercel.app/api/version
HTTP 402 Payment required

DEPLOYMENT_DISABLED
```

루트(`/`)도 동일 402 + `DEPLOYMENT_DISABLED` 응답. **Supabase/코드 레벨 장애가 아니라 Vercel 이 프로젝트 배포 자체를 중단시킨 상태** — 결제 수단 실패 또는 사용량 한도 초과로 추정.

**fan-out 패턴**: 이전 2026-10-14 사고(TypeError: fetch failed)와 마찬가지로 1개 근본 원인이 4개 cron 워크플로를 통해 7개 개별 inbound issue 로 쪼개져 들어옴 (#5184 runtime-error 10-26 14:24 → #5236 health-alert 10-27 20:08). 중간에 2026-10-27 12:09~13:04 사이 `lotto-pick-update`/`heartbeat-stale` 성공 기록 있어 **완전 연속 장애는 아니고 간헐적으로 배포가 복구됐다가 다시 막히는 패턴**일 가능성 있음 (Vercel 측 결제 재시도 cycle과 연동 추정).

## 원인

**미확정 — hub 는 Vercel billing 대시보드 접근 권한 없음**. 유력 가설:

1. moneyballscore Vercel 프로젝트가 **free tier 한도 초과** (대역폭/함수 실행시간 등) → 자동 배포 비활성화
2. 결제 수단(카드) 만료/실패로 **유료 플랜 청구 실패** → Vercel 이 배포 suspend
3. 조직/팀 단위 Vercel billing 이슈 (다른 프로젝트와 공유 계정일 경우 연쇄 영향)

## 해결

**미해결 — 사용자 결정 영역 (R6, 외부 SaaS 결제)**. 본 SKILL "비용 가드" 룰에 따라 hub 는 자율 결제/플랜 변경 절대 금지. hub 가 한 것:

- 7개 중복 inbound issue → 본 문서 참조 comment 후 전부 close (중복 조사 비용 절감, `incident-auto-close.yml` 패턴과 동일 — 근본원인 fan-out 1건으로 수렴)
- TODOS.md P0 승격 — 사용자가 Vercel 대시보드(`vercel.com/<team>/moneyballscore/settings/billing`)에서 직접 확인 필요
- moneyballscore 자체 develop-cycle (자율 운영 중으로 확인됨)이 이미 알고 있을 가능성 있으나, **결제는 moneyballscore 세션도 자율 해결 불가 영역** — 사용자 개입 필수

## 사전 탐지 방법

- `/api/health` 또는 `/api/version` 응답이 JSON 이 아니라 `Payment required\n\nDEPLOYMENT_DISABLED` plaintext 면 즉시 본 패턴으로 분류 (Supabase/코드 장애와 구분되는 명확한 시그니처)
- 4개 cron 워크플로(`health-alert`/`deploy-drift-alert`/`runtime-error-alert`/`heartbeat-stale`)가 **동시에 전부** 실패 시작하면 코드 버그보다 플랫폼 레벨(배포/인프라) 의심 우선

## 체크리스트

- [ ] 사용자가 Vercel billing 대시보드 확인 후 해소 — hub 는 다음 사이클 `/api/version` 재확인으로 해소 여부만 검증 가능
- [ ] 해소 확인되면 본 문서에 해소 일시 + 원인(한도초과 vs 결제실패) 추가
- [ ] 3번째 이상 재발 시 (플랫폼 레벨 배포 차단 유형) `_compiled-truth.md` 승격 검토

## 관련

- 다른 solution: `docs/solutions/monitoring/2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md` (증상 가족이지만 원인 레벨 다름 — 코드/DB vs 플랫폼/결제)
- Wiki entry: [agentic-worker-3layer-silent-drift-alert-coverage-architecture](/wiki/infrastructure/agentic-worker-3layer-silent-drift-alert-coverage-architecture) (본 4개 alert 가 설계대로 fan-out 한 실사례 — 알람 아키텍처 자체는 정상 작동)
- 원본 이슈: #5184, #5186, #5187, #5233, #5234, #5235, #5236
