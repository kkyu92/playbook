# [monitoring] Vercel 계정 전체 — HTTP 402 `DEPLOYMENT_DISABLED` (결제 문제, moneyball+허브 동시 영향)

**날짜**: 2026-10-27 ~ (진행 중, cycle 1608 기준 2026-11-08 에도 미해소 — **12일 이상 지속**)
**발생 범위**: `moneyballscore.vercel.app` 전체 (루트 `/`, `/api/health`, `/api/version` 전부 동일 증상) + **허브(playbook) 레포 PR CI 의 Vercel check 도 `Account is blocked` 로 FAIL (cycle 1602 신규 확인)** — 프로젝트 단위가 아니라 Vercel 계정 전체 차단으로 범위 확대
**관련 PR/커밋**: hub inbound issue #5184,#5186,#5187,#5233~#5236 (cycle 1598, 7건) + #5185,#5240,#5241,#5292,#5293,#5348,#5352~5354,#5356,#5357,#5360,#5363~#5365,#5409~5413,#5416~5420 (cycle 1602, 25건) — 전부 동일 근본 원인 fan-out. 허브 PR #5424 도 동일 원인으로 Vercel check FAIL.
**재발 여부**: 신규 증상 — `2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md` (`TypeError: fetch failed`, Supabase 쿼리 레벨 장애) 와 에러 시그니처 전혀 다름. 이번 건은 **Vercel 플랫폼/계정 레벨에서 배포 자체를 차단**.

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

**미확정 — hub 는 Vercel billing 대시보드 접근 권한 없음**. cycle 1602 확인으로 가설 3(계정 단위)이 유력해짐 — moneyball 단일 프로젝트가 아니라 허브까지 같은 Vercel 계정에서 차단됨.

1. moneyballscore Vercel 프로젝트가 **free tier 한도 초과** (대역폭/함수 실행시간 등) → 자동 배포 비활성화
2. 결제 수단(카드) 만료/실패로 **유료 플랜 청구 실패** → Vercel 이 배포 suspend
3. **[cycle 1602 확인] 조직/팀 단위 Vercel billing 이슈** — moneyball+허브가 같은 Vercel 계정 아래 있어 한쪽 결제 실패가 전체 프로젝트에 연쇄 영향. 허브 PR #5424 Vercel check 링크(`vercel.com/knowledge/why-is-my-account-deployment-blocked`)가 "계정" 단위 차단 문서를 직접 가리킴 — 프로젝트 단위 한도초과가 아니라 계정 레벨 결제 실패로 사실상 확정.

## 해결

**미해결 — 사용자 결정 영역 (R6, 외부 SaaS 결제)**. 본 SKILL "비용 가드" 룰에 따라 hub 는 자율 결제/플랜 변경 절대 금지. hub 가 한 것:

- cycle 1598: 7개 중복 inbound issue → 본 문서 참조 comment 후 전부 close
- cycle 1602: 추가 25개 중복 inbound issue (6일간 재발 누적) → 동일 방식 close + 허브 자체 영향 확인 사실 추가
- cycle 1604 (2026-11-04, 8일+ 지속): `/api/version` 재확인 여전히 402 → 추가 9개 중복 inbound issue(#5481/#5482/#5483/#5484/#5474/#5425/#5426/#5427/#5428) close. 재발 주기 2~3일 간격으로 고착화 확인.
- cycle 1605 (2026-11-04~05, 9일+ 지속): 4개 cron(health-alert/heartbeat-stale/runtime-error-alert/deploy-drift-alert) 추가 fan-out + mlb-schedule-status-backfill 신규 워크플로까지 동일 402 영향 확산 확인(#5497/#5498/#5499/#5500/#5509 close). GH Actions 로그 직접 확인: `status=402 body=Payment required` / `DEPLOYMENT_DISABLED` — billing 미해소 그대로.
- cycle 1608 (2026-11-05~08, 12일+ 지속): 3~4일간 재누적 14건 close — incident 4종(#5512/#5513/#5514/#5515, #5590/#5591/5592, #5633/#5636/#5637/#5638/#5640) + mlb-schedule-status-backfill raw 2건(#5586/#5641). 재발 주기 변화 없음(2~3일 간격 고착). 카테고리 `monitoring/` 누적 3건(2026-07-23 Sentry noise / 2026-10-14 Supabase fetch failed / 본 건) — `_compiled-truth.md` 승격 검토 임계 도달(체크리스트 미확인 항목), 다음 curate 사이클로 이월.
- cycle 1611 (2026-11-11, 15일+ 지속): 3일간 재누적 14건 close — incident 4종×3일(#5645~5648, #5694~5696, #5715, #5732, #5736, #5747, #5748) + backfill raw 2건(#5689/#5731). **분류 자동화 진전**: inbound body 에 에러 원문 부재로 시그니처 분류 실전 hit 0% 확인 → `monitoring-check.mjs` 에 fingerprint fan-out 경로 추가 (5종 fingerprint 3종+ 동시 = 플랫폼 레벨, `live402` 확인 옵션). 14/14 자동 분류 성공.
- cycle 1614 (2026-11-14, 18일+ 지속): 3일간 재누적 14건 close — incident 4종×3일(#5750~5753, #5798~5802, #5809~5812) + backfill raw 2건(#5794/#5803). **fan-out 분류 경로 첫 full dogfood 성공**: `triageInbound(items, {live402: true})` 로 14/14 자동 분류 (basis 전건 `fingerprint-fanout`), 수동 분류 0건. cycle 1611 의 시그니처 hit 0% gap 이 fan-out 경로로 완전 해소 확인.
- cycle 1615 (2026-11-16, 20일+ 지속): 2일간 재누적 5건 close — incident 4종(#5827/#5828/#5829/#5830) + backfill raw 1건(#5834). `triageInbound({live402: true})` 5/5 자동 분류 (basis 전건 `fingerprint-fanout`, unknown 0). 실측: `/` · `/api/health` · `/api/version` 전부 402 DEPLOYMENT_DISABLED. 재발 주기 2~3일 고착 그대로 — 사용자 billing 조치 전까지 계속 재누적.
- cycle 1616 (2026-11-17, 21일+ 지속): 1일간 재누적 5건 close — incident 4종(#5837/#5838/#5839/#5840) + backfill raw 1건(#5847). `triageInbound({live402: true})` 5/5 자동 분류 (basis 전건 `fingerprint-fanout`, unknown 0) — fan-out 경로 3번째 full dogfood. 실측: `/` · `/api/health` · `/api/version` 전부 402. 체크리스트 "`_compiled-truth.md` 승격 검토" 항목 — cycle 1610 에 `monitoring/_compiled-truth.md` 패턴 #3 으로 이미 반영 확인, 완료 처리.
- cycle 1618 (2026-11-19, 23일+ 지속): 2일간 재누적 9건 close — incident 4종×2일(#5848~5851, #5861/#5862/#5870/#5871) + backfill raw 1건(#5857). `triageInbound({live402: true})` 9/9 자동 분류 (basis 전건 `fingerprint-fanout`, unknown 0) — fan-out 경로 4번째 full dogfood. 실측: `/` · `/api/health` · `/api/version` 전부 402. 재발 주기 2~3일 고착 그대로.
- cycle 1621 (2026-11-25, 29일+ 지속): 1일간 재누적 5건 close — incident 4종(#5937/#5938/#5939/#5940) + backfill raw 1건(#5966). `triageInbound({live402: true})` 5/5 자동 분류 (basis 전건 `fingerprint-fanout`, distinctFanout 5종, unknown 0) — fan-out 경로 7번째 full dogfood, 누적 62/62 수동 0건. 실측: curl `/api/version` → HTTP 402. #5966 run log 직접 확인 — `status=402 body=Payment required / DEPLOYMENT_DISABLED` (backfill 워크플로가 prod scrape endpoint 의존 → 402 동반 실패 구조 재확인). "사이클 간격 1일 = 4~5건 하한" 관찰 2회 연속 재현 (1620→1621 각 5건).
- cycle 1620 (2026-11-24, 28일+ 지속): 1일간 재누적 5건 close — incident 4종(#5924/#5925/#5926/#5927) + backfill raw 1건(#5936). `triageInbound({live402: true})` 5/5 자동 분류 (basis 전건 `fingerprint-fanout`, distinctFanout 5종, unknown 0) — fan-out 경로 6번째 full dogfood. 실측: curl `/api/version` → HTTP 402 `DEPLOYMENT_DISABLED`. cycle 1619 retro 의 "재누적 2~3일 후 예상"보다 빠른 1일 재누적 — 4종 cron 이 매일 발화하는 구조라 사이클 간격 1일이면 4~5건이 하한.
- cycle 1619 (2026-11-23, 27일+ 지속): 5일간 재누적 19건 close — incident 4종×4일(#5874~5877, #5891~5894, #5903/#5904/#5906/#5907, #5917/#5921/#5922/#5923) + backfill raw 3건(#5884/#5905/#5918). `triageInbound()` 19/19 자동 분류 (basis 전건 `fingerprint-fanout`, distinctFanout 5종 — live402 옵션 없이도 확정) + curl `/api/version` 402 별도 재확인 — fan-out 경로 5번째 full dogfood. 누적 자동 분류 61/61, 수동 0건. 사이클 간격이 2일→5일로 벌어지자 재누적 건수도 5건→19건으로 비례 증가 — 재발 주기 자체는 2~3일 고착 그대로.
- TODOS.md P0 승격 + 2차 갱신 (범위: moneyball 단독 → Vercel 계정 전체로 확대 기재) — 사용자가 **계정 레벨** Vercel 대시보드 billing 확인 필요
- moneyballscore 자체 develop-cycle (자율 운영 중으로 확인됨)이 이미 알고 있을 가능성 있으나, **결제는 moneyballscore 세션도 자율 해결 불가 영역** — 사용자 개입 필수

- **cycle 1625 (2026-12-10) — 402 해소 확인, 후속 phase 로 이관**: `curl /api/version` → HTTP 200. 단 prod 가 `48effc5`(2026-10-26, 차단 직전 마지막 성공 배포)에 고정되고 12-08 부터 신규 배포가 생성 즉시 failure. 402 family 는 종료, 이후 inbound 는 [2026-12-10-moneyball-vercel-deploy-instant-fail-stale-prod](2026-12-10-moneyball-vercel-deploy-instant-fail-stale-prod.md) 로 분류 (`monitoring-check.mjs` 귀속 분기 추가).

- **cycle 1655 (2026-12-14) — 재발 (2차 차단, 2026-12-11 12:37Z~)**: 12-10 해소 확인 약 하루 뒤 다시 402. moneyball `/`·`/api/health`·`/api/version` 과 **허브 `playbook-virid-xi.vercel.app` 도 402** → 1차와 같이 계정 전체 차단. inbound 6건 close (#6196/#6200/#6201/#6202/#6204 는 402 family, #6195 는 gateway blip). `triageInbound({live402: true})` 6/6 자동 분류, unknown 0. 교훈: "해소"는 한 번의 200 확인으로 확정되지 않는다. 결제·한도형 차단은 원인(결제 수단, 월 한도 주기)이 해결되지 않으면 바로 재발하므로 해소 후 며칠은 재확인 대상으로 둔다. TODOS P0 재등록.

- **cycle 1660 (2026-12-14) — 처리 방식 변경: 닫지 말고 1건 열어두기**: #6196 을 닫은 지 10분 만에 같은 fingerprint 로 #6208 이 새로 생김. 원인은 우리 쪽 처리 방식. `auto-ingest.yml` 의 dedup 은 **열린** 이슈만 찾으므로, 이슈를 닫으면 다음 실패(3시간 주기)가 새 이슈를 만든다. 1·2차 차단 동안 수동 close 한 100건 이상이 거의 다 이렇게 생긴 것. → #6208 을 `blocked-external` 라벨로 열어두고 재발은 코멘트로 흡수. 닫는 조건은 `/api/health` 200 회복.
- **cycle 1661 (2026-12-14) — 같은 원인, 다른 fingerprint 는 별도 추적 이슈**: heartbeat-stale (#6209, `pipeline_runs` 마지막 성공 2026-12-12T03:17Z, 45.4h) 도 402 fan-out. `pipeline_runs` 는 Vercel `/api/pipeline` 라우트가 기록하고 CF Worker cron 이 호출하므로 402 동안 성공 행이 안 쌓인다. auto-ingest dedup 은 fingerprint 단위라 #6208 에 합쳐지지 않음 → #6209 도 `blocked-external` 로 열어둠. 지금 열린 추적 이슈 2건 (health-alert / heartbeat-stale). 나머지 fan-out fingerprint (runtime-error-alert / deploy-drift-alert / backfill) 가 들어오면 같은 방식.
- **cycle 1664 (2026-12-14) — 세 번째 fingerprint 도 예고대로 같은 방식**: deploy-drift-alert (#6210) run 로그 `status=402 body=Payment required DEPLOYMENT_DISABLED`. `blocked-external` 라벨로 열어둠 → 열린 추적 이슈 3건 (health-alert / heartbeat-stale / deploy-drift-alert). 남은 후보는 runtime-error-alert / backfill. 새 fingerprint 마다 사이클 1회가 라벨 붙이는 데만 쓰이므로, 차단이 더 길어지면 auto-ingest 가 `blocked-external` 이 열려 있는 동안 같은 소스의 신규 incident 에 라벨을 자동으로 붙이게 하는 쪽을 검토할 만하다.

## 사전 탐지 방법

- `/api/health` 또는 `/api/version` 응답이 JSON 이 아니라 `Payment required\n\nDEPLOYMENT_DISABLED` plaintext 면 즉시 본 패턴으로 분류 (Supabase/코드 장애와 구분되는 명확한 시그니처)
- 4개 cron 워크플로(`health-alert`/`deploy-drift-alert`/`runtime-error-alert`/`heartbeat-stale`)가 **동시에 전부** 실패 시작하면 코드 버그보다 플랫폼 레벨(배포/인프라) 의심 우선

## 체크리스트

- [ ] 외부 요인으로 장기화되는 동안 fingerprint 별 이슈 1건을 `blocked-external` 라벨로 열어둔다 (닫으면 다음 실패가 새 이슈를 만든다)
- [ ] 사용자가 Vercel billing 대시보드 확인 후 해소 — hub 는 다음 사이클 `/api/version` 재확인으로 해소 여부만 검증 가능
- [ ] 해소 확인되면 본 문서에 해소 일시 + 원인(한도초과 vs 결제실패) 추가
- [x] 3번째 이상 재발 시 (플랫폼 레벨 배포 차단 유형) `_compiled-truth.md` 승격 검토 — ✅ `monitoring/_compiled-truth.md` 패턴 #3 반영 완료 (cycle 1610 작성, cycle 1616 확인)

## 관련

- 다른 solution: `docs/solutions/monitoring/2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md` (증상 가족이지만 원인 레벨 다름 — 코드/DB vs 플랫폼/결제)
- Wiki entry: [agentic-worker-3layer-silent-drift-alert-coverage-architecture](/wiki/infrastructure/agentic-worker-3layer-silent-drift-alert-coverage-architecture) (본 4개 alert 가 설계대로 fan-out 한 실사례 — 알람 아키텍처 자체는 정상 작동)
- 원본 이슈: #5184, #5186, #5187, #5233, #5234, #5235, #5236
