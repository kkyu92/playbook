# [monitoring] moneyball — 402 해소 후 prod 가 10-26 배포에 고정, 신규 배포 생성 즉시 실패

**날짜**: 2026-12-08 ~ (진행 중, cycle 1625 기준 2026-12-10 미해소)
**발생 범위**: `kkyu92/moneyballscore` Vercel 프로젝트 — Production + Preview 배포 전부. 허브(playbook) 배포는 정상 (같은 날 Production 배포 success 3건).
**관련 PR/커밋**: hub inbound #6120~#6123, #6125, #6126, #6129, #6130 (`vercel-deploy-<sha>` fingerprint 8건) + fan-out #6067~#6070, #6112, #6115, #6116 (cycle 1625 close)
**재발 여부**: 신규 phase — `2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md` (402 차단) 의 후속. 근본 계보 동일(배포 불가), 증상 시그니처 다름.

## 문제

cycle 1625 (2026-12-10) 실측:

```
$ curl https://moneyballscore.vercel.app/api/version
HTTP 200
{"commit_sha":"48effc5...","commit_ref":"main","deploy_env":"production",...}
```

- **402 `DEPLOYMENT_DISABLED` 는 해소됨** — 사이트는 다시 응답.
- 그러나 서빙 중인 배포는 `48effc5` (2026-10-26 cycle-retro 커밋 = 402 차단 직전 마지막 성공 배포). main HEAD `d98b53a` 대비 **1272 커밋 뒤처짐** (`compare d98b53a...48effc5` → behind_by=1272).
- 2026-12-08 부터 GitHub deployment 가 다시 생성되기 시작했으나 (10-27~12-07 0건 → 12-08 4건, 12-09 4건) **전부 failure**.
- 실패 deployment 는 생성 시각과 failure status 시각이 **같은 초** (`8403408332`: created 08:07:58Z, failure 08:07:58Z) — 빌드가 돌지도 않음. 빌드/코드 오류가 아니라 계정·프로젝트 레벨 거부.
- 커밋 작성자 무관: 사람 커밋(`d98b53a`, kkyu92) 과 bot 커밋(`44870aa`/`24d93a7`/`f0405cc`, github-actions[bot]) 모두 동일 실패 → Hobby 플랜 "git author 접근권한" 차단 가설 기각.
- 같은 커밋의 GH Actions CI `check` 는 success (5분 소요) — 코드 빌드 자체는 정상.
- `deploy-drift-alert` 가 정확히 이 상황을 잡음: `deploy drift detected — main HEAD (d98b53a5) vs production (48effc5) mismatch. 1272 commit ahead`.

## 원인

**미확정 — Vercel 배포 로그(`vercel inspect dpl_... --logs`)는 사용자 계정 인증 필요**. hub 세션에서 `npx vercel inspect` 시도 → `No existing credentials found` + `fetch failed` (사내망 + 미로그인). 후보:

1. 결제는 복구됐지만 moneyball 프로젝트가 **사용량 초과로 paused/blocked 상태 잔존** (서빙은 허용, 신규 빌드는 거부)
2. Hobby 플랜 **build/deployment 한도** (일일 배포 수 등) 소진 — 단, 하루 4건 수준이라 가능성 낮음
3. 프로젝트 설정 변경 (Git 연결/빌드 설정) 으로 즉시 실패

허브 배포는 같은 기간 정상 → 계정 전체 차단(402 phase 의 가설 3)은 해소, **moneyball 프로젝트 단위 문제**로 범위 축소.

## 해결

**미해결 — 사용자 영역 (R6, Vercel 대시보드)**. 사용자 확인 순서:

```bash
npx vercel login
npx vercel inspect dpl_2pAQ1mfgJ5K7sv6JFZ7PY9GCLFm9 --logs   # d98b53a Production
# 또는 Vercel 대시보드 → moneyballscore → Deployments → 실패 배포 → 사유 확인
```

hub 가 한 것 (cycle 1625):

- `scripts/lib/monitoring-check.mjs` 에 패턴 `vercel-deploy-instant-fail-stale-prod` 추가 — `vercel-deploy-<sha>` fingerprint 를 시그니처로 즉시 분류
- fan-out family 귀속 분기: batch 에 vercel-deploy 실패가 섞이거나 `live402:false` (curl 200 확인) 면 4종 cron fan-out 을 402 가 아닌 본 패턴으로 귀속. 해소된 402 원인을 계속 참조하는 오분류 방지 (tests 5건 추가)
- dogfood: open inbound 16건 → `triageInbound({live402:false})` 15/15 자동 분류 + 1건 무관 (ECONNRESET 단발) → 전부 close

## 사전 탐지 방법

- `curl -s https://moneyballscore.vercel.app/api/version | jq .commit_sha` 와 `gh api repos/kkyu92/moneyballscore/commits/main --jq .sha` 비교. 서빙 sha 가 수일째 고정 = 본 패턴
- deployment status `created_at == failure created_at` (0초 실패) = 빌드 전 거부. 빌드 실패는 분 단위 간격
- 서빙 sha 의 커밋 날짜가 차단 시작일 직전이면 "차단 전 마지막 성공 배포에 고정" — 차단 해소 ≠ 배포 정상화

## 체크리스트

- [x] 402 해소 확인 (curl 200)
- [x] 서빙 sha vs main HEAD 비교 (1272 behind)
- [x] 0초 실패 + 작성자 무관 확인
- [x] monitoring-check 분류기 phase 전환
- [ ] 사용자: `vercel inspect --logs` 로 실패 사유 확인 (R6)
- [ ] 해소 후 첫 성공 배포 시 drift-alert green 확인 → 본 문서 RESOLVED

## 관련

- 선행 phase: [2026-10-27-moneyball-vercel-deployment-disabled-payment-required](2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md)
- 분류기: `scripts/lib/monitoring-check.mjs`, `tests/monitoring-check.test.ts`
