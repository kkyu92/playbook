# [monitoring] Compiled Truth

## 종합 (5건, 최종 갱신 2026-12-19)

- **재발 횟수**: 5개 패턴 (솔루션 문서 5건) (개별 fan-out inbound 는 80건+ — 패턴당 중복 다수)
- **현재 최선 해결책**: 에러 시그니처 문자열로 즉시 분류 → 분류표의 대응 action 적용. 고정 fingerprint 로 반복 재발하는 외부 장애는 **close 하지 않고** `blocked-external` 로 열어둔다 (`track-open`, cycle 1660 정책 → cycle 1683 분류기 반영)
- **코드 게이트 승격**: ✅ 완료 — `scripts/lib/monitoring-check.mjs` warning-only detector (2026-11-10 cycle 1610 ship, tests 13건 green). dogfood 7회 full 성공: cycle 1614 (14/14), 1615 (5/5), 1616 (5/5), 1618 (9/9), 1619 (19/19), 1620 (5/5), 1621 (5/5) — 합계 62/62 자동 분류, 수동 0건. auto-fix 전환은 billing(R6) 해소 후 비-402 분포 재확인 시 검토
- **마지막 발생**: 2026-12-18 (#5 CLI 한도, #6220 재발). 402 2차 차단 2026-12-11 12:37Z~ 진행 중 (4종 cron fingerprint 추적 이슈 #6208~#6211 열어둠)

### 주요 교훈 요약

| # | 문제 | 핵심 해결 | 반복? |
|---|------|-----------|-------|
| 1 | Supabase/Cloudflare 게이트웨이 502/522 → `select failed: <!DOCTYPE html>` Sentry noise | 외부 인프라 blip — HTML 본문 + `SentryUptimeBot` 조합이면 조사 없이 solution 참조 close | 4건 (2026-05-29×2, 07-21, 07-23) |
| 2 | `/api/health` `TypeError: fetch failed` — health 전용 2개 쿼리만 15h+ 지속 실패 | 미해결 (moneyball 코드 영역). 단일 쿼리 경로 vs 광역 blip 구분이 핵심 | 2건째 sub-pattern (2026-10-14) |
| 3 | Vercel 계정 402 `DEPLOYMENT_DISABLED` — 결제 차단, moneyball+허브 동시 영향 | R6 사용자 결제 영역 — fingerprint 별 추적 이슈 1건을 `blocked-external` 로 열어두고 재발은 auto-ingest 코멘트로 흡수 (닫으면 3시간 뒤 재생성) | 90건+ fan-out (1차 2026-10-27~12-07, cycle 1625 해소). **2차 재발 2026-12-11~ 진행 중** |
| 4 | 402 해소 후 prod 가 차단 직전 배포(10-26)에 고정 + 신규 배포 생성 즉시(0초) failure | R6 — `vercel inspect --logs` 사용자 확인 필요. 차단 해소 ≠ 배포 정상화 | 15건 (2026-12-08~, `vercel-deploy-<sha>` 커밋당 Preview+Production 2건) |
| 5 | Claude CLI 사용량 한도가 워커 token-monitor 에서 `claude-cli-token-dead` (critical, 재로그인 안내) 로 보고 | 재로그인 무효 — stdout 의 reset 시각 지나 Auto-publish 성공 확인 후 close. 원인은 워커 한도 정규식이 모델 이름 든 새 문구(`hit your Fable limit`)를 모름 | 6회+ (#4725, #5883, #5902, 11/19~21 3건, 12/06 7건, #6220) |

### 에러 시그니처 즉시 분류표 (fast-triage)

| 시그니처 (본문 매칭) | 패턴 | 대응 |
|---|---|---|
| `DEPLOYMENT_DISABLED` 또는 `Payment required` | #3 플랫폼 결제 차단 | `track-open` — close 금지, `blocked-external` 추적. `/api/health` 200 회복 시 close |
| Fingerprint `vercel-deploy-<sha>` | #4 stale prod 배포 즉시 실패 | solution 참조 close (sha 별 fingerprint 라 재생성 X), R6 대기. 동반 4종 cron fan-out 은 #4 귀속이되 `track-open` |
| `TypeError: fetch failed` | #2 health 쿼리 경로 장애 | 미해결 — close 하지 않고 solution 참조 comment |
| `select failed:` + `<!DOCTYPE html>`/`<html>` | #1 게이트웨이 blip | solution 참조 close |
| `hit your <모델> limit` / `reached your <모델> limit` / `weekly limit` / `usage limit` | #5 CLI 사용량 한도 | solution 참조 close (reset 이후). 재로그인 안내 무시 |

### 메타 패턴

1. **1 근본 원인 → N cron fan-out**: health-alert / deploy-drift-alert / runtime-error-alert / heartbeat-stale 4개 cron 이 같은 근본 원인을 각각 별도 inbound issue 로 쪼갬. 4개 cron 이 **동시 전부** 실패 시작 = 코드 버그보다 플랫폼 레벨 의심 우선.
2. **에러 시그니처 문자열 = 가장 싼 분류기**: #4 (fingerprint) 를 뺀 4개 패턴 전부 본문 문자열 1개로 즉시 구분 가능. 조사 비용은 분류 실패 시에만 지불.
3. **외부 영역 (R6/타 레포) 패턴은 close 정책이 갈림**: 자연 해소형(#1)은 즉시 close, 미해결 지속형(#2)은 참조 comment 만, 사용자 대기형(#3)은 **열어두고 추적** + TODOS P0 유지. 기준은 "닫으면 같은 fingerprint 가 재생성되는가" — 고정 fingerprint 반복 cron 은 닫으면 dedup 이 깨져 이슈가 무한 증식 (1·2차 차단 100건+ 수동 close 의 실체).

## 개별 솔루션 목록

1. [supabase-cloudflare-gateway-timeout-sentry-noise](2026-07-23-supabase-cloudflare-gateway-timeout-sentry-noise.md) — 게이트웨이 HTML noise
2. [moneyball-health-api-sustained-fetch-failed-supabase](2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md) — health 쿼리 fetch failed
3. [moneyball-vercel-deployment-disabled-payment-required](2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md) — Vercel 402 결제 차단 (해소)
4. [moneyball-vercel-deploy-instant-fail-stale-prod](2026-12-10-moneyball-vercel-deploy-instant-fail-stale-prod.md) — 402 후속: stale prod + 배포 즉시 실패
5. [claude-cli-usage-limit-misclassified-as-auth](2026-12-19-claude-cli-usage-limit-misclassified-as-auth.md) — CLI 사용량 한도가 재로그인 안내로 보고 (`hit`/`reached your <모델> limit`)
