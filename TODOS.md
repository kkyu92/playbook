# TODOS

## [P0] Vercel 계정 전체 배포 차단 재발 — 402 DEPLOYMENT_DISABLED (2026-12-11~, cycle 1655 진단)

**상태**: 🔴 OPEN — 사용자 Vercel 결제/한도 확인 필요 (hub 자율 해결 불가, 비용 가드).
**실측 (cycle 1655, 2026-12-14)**: `moneyballscore.vercel.app` `/`·`/api/health`·`/api/version` 전부 `HTTP 402 Payment required / DEPLOYMENT_DISABLED`. **허브 `playbook-virid-xi.vercel.app/login` 도 402** → 프로젝트 단위가 아니라 계정 전체. 12-10 cycle 1625 에서 해소 확인된 지 약 하루 만에 재발.
**시작 시점**: moneyball `health-alert` 마지막 성공 2026-12-11 09:37Z → 첫 실패 12:37Z (KST 12-11 21:37). 이후 3시간 주기 전부 실패.
**영향**: moneyball 4종 alert cron + backfill 반복 실패 → inbound 재누적 (cycle 1655 에서 6건 close: #6196/#6200/#6201/#6202/#6204 + gateway blip #6195). 허브 사이트도 접근 불가.
**Action (사용자)**: Vercel Account → Billing/Usage 확인 (10-27 1차 차단과 같은 원인인지, 12-10 해소가 일시 조치였는지). 해소 후 hub 는 다음 사이클 `curl /api/version` 200 확인만 하면 됨.
**관련**: `docs/solutions/monitoring/2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md` (재발 기록 추가), `scripts/lib/monitoring-check.mjs` `triageInbound({live402:true})` 6/6 자동 분류.
**추적 이슈 (cycle 1660)**: #6208 을 `blocked-external` 라벨로 열어둠 — 재발은 여기 코멘트로 쌓이고 새 이슈가 안 생김. 402 해소 확인 후 close.
**감지 (cycle 1656)**: 허브 자기 사이트 확인 job 추가 — `gemini-key-health.yml` `hub-prod` (매일 KST 08:00, Cloudflare dispatch). 실패 시 `hub-prod-health` 라벨 issue 1개 유지, 200 회복 시 자동 close → 해소 여부를 사람이 따로 확인할 필요 없음. batch push 후 첫 실행부터 동작.

## [P1] moneyball 사이클이 12-10 이후 멈춤 — 402 가 풀려도 저절로 재개되지 않을 수 있음 (cycle 1922, 2026-12-26)
**실측**: moneyball 의 마지막 사이클 커밋은 cycle 4360 (2026-12-10 12:30Z, `release` partial, 다음 추천 `release-retry`). 그 뒤 moneyball 커밋은 봇 `data(...)` 8개뿐이다. 허브가 받은 worker-lesson 도 12-10 12:30Z 가 마지막 (11월 183건, 12월 119건 → 그 뒤 15일 0건). 계정 전체 402 는 그보다 하루 뒤(12-11 12:37Z)에 시작됐다.
**왜 적어 두나**: heartbeat-stale incident(#6209)는 `blocked-external`(402) 로 묶여 사이클 선택 대상에서 빠져 있다. 그런데 heartbeat 가 보는 Supabase `pipeline_runs` 마지막 성공은 12-12 03:17Z 로 402 시작보다 뒤이고, 사이클은 402 전에 이미 멈췄다. 402 와 다른 원인(사이클을 돌리던 장비·스케줄러)일 수 있다. 이 PC 에는 moneyball 사이클 launchd 가 없다 (`launchctl list` 에 dch-* 와 feedback-sync 만 있음).
**Action (사용자)**: moneyball 사이클을 어느 장비에서 돌릴지 확인. 402 해소 후에도 heartbeat-stale 이 계속 열려 있으면 이 항목이 원인이다.
**원인 확정 (cycle 1934, 2026-12-27)**: 사이클을 띄우던 것은 구 PC 의 crontab `0 17 * * * ~/.develop-cycle/fire-daily.sh` (매일 17:00 KST `/develop-cycle 40`). `~/.develop-cycle/fire-daily.log` 의 마지막 자동 실행은 12-06 이고 로그 경로가 구 PC 홈(`/Users/kyusikkim/...`). 이 PC 는 `crontab -l` 이 비어 있고 moneyball 용 launchd 도 없다 — 12-10 의 4311~4360 은 수동 실행. `fire-daily.sh` 자체는 이 PC 경로로 이미 고쳐져 있다(12-07). 허브 #6236(유입 멈춤 알림, cycle 1933 신설 검사의 첫 실제 감지)이 같은 원인. 재개하려면 예약 1개만 다시 걸면 되지만, launchd 로 걸 땐 허브와 같은 함정(`AbandonProcessGroup`, `cd`, PATH — 메모리 pc-migration)을 피하고, Vercel Hobby 하루 배포 한도·402 가 남아 있어 사용량·배포 영향을 같이 판단해야 한다. 일부러 멈춘 것이면 #6236 을 닫는다(같은 멈춤으로 다시 만들지 않음).

## [P1] silver-autopilot Run Pipeline 이 한 번도 실행되지 않음 — 러너 0대 (cycle 1887, 2026-12-24)

**증상**: `run-pipeline.yml` 은 `runs-on: [self-hosted, home]` 인데 silver-autopilot 저장소에 등록된 러너가 0대. 허브 Cloudflare 워커가 매일 UTC 16:00 dispatch (204 정상) → 24시간 queued → cancelled. 조회 가능한 196회(최소 2026-06~) 전부 cancelled, 성공 0. 이 장비의 러너 `home-mbp` (`~/actions-runner`) 는 blog-autopilot 전용이고, `runner-watchdog.sh` 도 blog-autopilot 만 봄. silver 마지막 커밋 224일 전 (사실상 휴면).
**허브 쪽 조치 완료**: 관제탑 `/projects` 가 이제 "⚠ Run Pipeline — 최근 N회 실행되지 않음" 경고 + queued 를 "대기"(진행중 아님), cancelled 를 경고색으로 표시 (`src/lib/stalled-workflows.ts`).
**Action (사용자, 셋 중 하나)**:
1. silver 를 계속 돌릴 거면 러너 등록 — 단 저장소가 **PUBLIC** 이라 GitHub 권고상 self-hosted 러너는 비공개 저장소에서만 쓰는 것이 안전. 비공개 전환 후 등록 권장
2. 집 장비가 필요 없는 단계면 `runs-on: ubuntu-latest` 로 변경
3. 휴면이면 `cloudflare-worker/src/worker.ts` 의 `utcHour === 16` silver dispatch 제거 후 `wrangler deploy` (Cloudflare 배포 = 사용자 영역)

## [P1] blog-autopilot 한도 판정 정규식 3곳 — 사용량 한도를 "재로그인" 으로 보고 (cycle 1786, 2026-12-19)

**증상**: #6220 — stdout `You've hit your Fable limit · resets Dec 20 at 7pm` 인데 critical `claude-cli-token-dead-*` + "claude logout && claude login" 안내. 5회+ 재발 (#4725/#5883/#5902/12-06 7건).
**고칠 곳 (blog-autopilot)**: `.github/workflows/token-monitor-claude.yml` (`weekly limit|usage limit`), `src/lib/healthcheck.ts` `isTransient()`, `scripts/daily-check.ts` (`You've hit your limit`) → `(hit|reached) your (\S+ ){0,3}limit|weekly limit|usage limit` + 위 stdout 원문 회귀 테스트.
**상태**: blog 세션에 요청 보냈으나 권한 모드 차이로 승인 없이 만료 (미전달, 재전송해도 같은 이유로 보류). blog 세션에서 직접 처리하거나 허브 세션에 "blog-autopilot 정규식 고쳐" 지시.
**허브 쪽은 완료**: `monitoring-check.mjs` `claude-cli-usage-limit`, `docs/solutions/monitoring/2026-12-19-claude-cli-usage-limit-misclassified-as-auth.md`.

## [P1] GH_PAT 에 silver-autopilot 쓰기 권한 없음 — 허브→워커 알림 매번 실패 (cycle 1725 진단, 2026-12-16)

**상태**: 🔴 OPEN — 토큰 범위 변경은 사용자 영역 (secret).
**증상**: `notify-workers.yml` 이 silver-autopilot 에 이슈 코멘트를 달 때 `Resource not accessible by personal access token (addComment)` 로 실패 (run #65, 이슈 #6218). blog-autopilot·moneyball 은 정상 전달. run #64 의 "label not found" 도 같은 뿌리.
**Action (사용자)**: GitHub → Settings → Developer settings → Personal access tokens 에서 허브 `GH_PAT` 로 쓰는 토큰의 Repository access 에 `kkyu92/silver-autopilot` 추가 + Issues: Read and write. 고친 뒤 #6218 close.
**2027-04-27 만료 갱신 때 주의 (cycle 1812)**: 새 토큰은 playbook 만이 아니라 `workers.config.json` 의 워커 저장소 전부를 골라야 한다 (워커에 Issues 쓰기·Contents 읽기·Actions 읽기). 예전 갱신 안내문이 playbook 만 적어 두어 지금의 silver-autopilot 누락과 같은 일이 전 워커로 번질 수 있었다 — `pat-expiry-check.yml` 알림 본문이 이제 `scripts/pat-required-access.mjs` 로 목록을 만든다. `node scripts/pat-required-access.mjs` 로 바로 확인 가능.
**그때까지**: content 가 바뀌는 push 마다 이 워커 전달만 실패하고 #6218 에 코멘트가 쌓인다 (이제 사유 포함). 누락분은 사이클이 로컬 인증으로 수동 전달 — 1705(21건), 1725(16건), 1807(12건, run #67·#68 범위 `4ef4de38...3be9ebbc`) 전달 완료. 다음 수동 전달은 `3be9ebbc` 이후 실패 run 부터 — #6218 의 실패 코멘트에 적힌 base_sha 로 `git diff --name-only --diff-filter=AM <base>...<head> -- 'content/**.mdx' | node scripts/notify-workers.mjs` 를 돌려 silver-autopilot 버킷만 #2 에 코멘트. **cycle 1826**: run #69(`599bb198...21ef0a35`) 미전달 + 봇 병합 누락분 백필 태깅 커밋(`969e6f4a`, silver 5건)도 다음 push 의 실패 run 에 포함됨 — 그 run base 부터 함께 전달. **cycle 1834**: `599bb198...ce0e871a`(run #69 + 1826 백필 포함 로컬 미push 분) silver 80건 전달 완료. 다음 batch push 의 실패 run 은 'cycle 1834 retro' 커밋까지 이미 전달된 범위 — 그 뒤 커밋부터만 전달. **cycle 1845**: run #70·#71 범위 `16d780fd...7b985c25`(1834 retro 뒤 ~ 12/21 태깅 커밋) silver 3건 전달 완료 — 다음은 `7b985c25` 뒤 커밋부터. **cycle 1876**: run #73·#74 범위 `7b985c25...16d14121` silver 2건 전달 완료 — 다음은 `16d14121` 뒤 커밋부터. **cycle 1894**: run #76 범위 `cbda5a2c~1...4ba8a02a` silver 1건 전달 완료  **cycle 1914**: run #77·#78 범위 `4ba8a02a...56d56a51` silver 5건 전달 완료 — 다음은 `56d56a51` 뒤 커밋부터. #6218 에 `blocked-external` 라벨 부착(사이클 선택 대상 제외). silver 는 러너 0대·224일 휴면(위 [P1])이라 이 수동 전달은 받아 처리할 쪽이 없다 — silver 정리 결정이 나면 이 항목도 같이 닫힌다. 보관(archived) 글은 이제 notify-workers.mjs 가 뺀다.
**관련**: `docs/solutions/ci-github-actions/2026-12-15-notify-workers-label-create-error-swallowed.md`

## [P2] blog-autopilot 공개 저장소 커밋 6개의 작성자 신원 — 기록 재작성 여부 결정 (cycle 1890, 2026-12-24)

자체 러너 작업 폴더(`~/actions-runner/_work/`)가 `~/projects/` 밖이라 전역 git 설정의 다른 신원이 적용돼, 2026-12-10~12-15 에 러너가 만든 커밋 6개(`4ea0664`·`4881f9b`·`606d957`·`7b531bb`·`bdfd449`·`585c3fd`)가 개인 계정이 아닌 신원으로 공개됐다.
- 재발 방지 (완료): 전역 git 설정에 "원격이 kkyu92 저장소면 개인 신원" 규칙 추가 — 폴더 위치와 무관. 러너 폴더·임시 복제본 모두 개인 신원 확인. batch push 검사(`push-leak-check.sh`)도 커밋 신원을 본다.
- 남은 결정 (사용자): 이미 공개된 6개 커밋은 기록 재작성 + force-push 해야만 지워진다. 그대로 둘지 결정.
- **추가 (cycle 1891)**: 같은 저장소의 네이버 발행 launchd 설정 파일 6개(`scripts/naver/launchd/*.plist`, 12-10~15 커밋 5개)에 이 장비의 홈 경로가 절대 경로로 박혀 공개돼 있다. launchd 가 절대 경로를 요구해서 생긴 것. 워커 쪽 권장: plist 는 `__HOME__` 자리표시자로 두고 설치 스크립트가 `$HOME` 으로 바꿔 `~/Library/LaunchAgents/` 에 복사. 허브 batch push 검사는 이제 실행 장비의 홈 경로를 항상 금지어로 본다(목록 수정 불필요). 이미 공개된 이력은 위 6개 커밋과 같이 force-push 여부를 함께 결정.
- **추가 (cycle 1892)**: 커밋이 아니라 **이슈로도** 계속 새고 있다. 네이버 원고 생성·발행 실패 알림이 오류 스택(장비 홈 절대 경로 포함)을 그대로 이슈 본문에 싣는다 — 12-08 이후 7건(#462·#466·#481·#488·#495·#502·#510), 12-19 부터 매일 1건씩 늘어나는 중. 워커 자동 분석 코멘트 5건(#455·#464·#489·#505 등)도 경로를 인용. 허브가 쓰는 경로(playbook 이슈·코멘트 729건, moneyballscore 137건, silver-autopilot 6건)는 0건. 워커 쪽 권장: 실패 알림이 모두 지나는 `scripts/naver/lib/alert.ts` 의 `alert()` 에서 본문의 `$HOME` 을 `~` 로 바꾼 뒤 게시 (한 곳). 이미 올라간 이슈는 본문 수정으로 지울 수 있지만 수정 기록이 남으므로 force-push 결정과 같이 판단. push 검사는 커밋만 보므로 이 경로는 못 막는다.

## [P2] 긱뉴스 스카우트가 하루 기사의 절반 가까이를 못 봄 — 실행 빈도 결정 필요 (cycle 1873, 2026-12-23)
**실측**: 피드(`news.hada.io/rss/news`)는 페이지 넘김 없이 항상 최신 20개만 준다 (`?page=` `?limit=` 무시, feedburner 동일, HTML `/new?page=2` 는 2건뿐). 12-23 기준 20개 = 약 13~15시간치. 스카우트는 하루 1회(06:00 KST)라 직전 24시간 중 9~10시간치(약 11~13건)를 평가 없이 넘긴다 — 주로 낮 시간대. topic id 증가로 본 게시량은 하루 약 60 id(공개 기사 약 45건). 실행은 매번 success.
**이번 사이클 조치**: `scout-geeknews.mjs` 가 실행마다 `📏 피드 커버리지 N%` 를 찍고 놓친 추정 건수를 run 경고·요약에 남긴다 (해결 아님, 가시화).
**결정할 것**: `cloudflare-worker/src/worker.ts` 에서 스카우트만 하루 3회(8시간 간격, 예: UTC 05·13·21) dispatch. 필요한 변경 — (1) `daily-ingest-geeknews.yml` 에 `scout_only` 입력 추가 (gap-pull·manifest PR 은 하루 1회 유지) (2) worker 시각 분기 추가 + 배포 (3) 스카우트 env `SCOUT_INTERVAL_HOURS=8`. Gemini 호출은 스카우트 1회당 매칭 1건 + entry 생성 최대 2건(PLAYBOOK_HIGH_CAP)이라 하루 최대 +6건 — entry 생성 상한을 하루 단위로 유지할지도 함께 결정. worker 배포가 사용자 영역이라 보류. 하지 않기로 하면 경고 문구의 "회복 불가" 를 받아들이는 것.

## [DONE 2026-12-17 cycle 1759] 코드 예제의 gpt-4o·gpt-4o-mini 교체 — 2027-01-14 종료 (cycle 1752)

**상태**: ✅ 활성 글 56개 교체 (`99d2696e`). `RETIRING_MODELS` 도 활성 글 검사(vitest) 대상이 되어 규칙을 옮길 필요가 없어짐.
**근거**: OpenAI 폐기 표 (https://developers.openai.com/api/docs/deprecations) — 둘 다 2027-01-14 종료, 대체 `gpt-6-luna`.
**할 일**: 활성 글 예제 교체 → `scripts/lib/retired-models.mjs` 의 해당 규칙을 `RETIRING_MODELS` 에서 `RETIRED_MODELS` 로 이동 (CI 검사 대상이 됨). 새 모델의 `max_tokens`·`temperature` 지원 여부를 문서로 먼저 확인할 것.
**같은 목록**: `claude-opus-4-5` 2027-01-22 종료 (활성 글 예제에서는 쓰는 곳 없음).

## [DONE 2026-12-10] pnpm 12 정식 마이그레이션 (cycle 1612 진단 → cycle 1637 해소)

**해소 (cycle 1637)**: overrides / onlyBuiltDependencies 를 `pnpm-workspace.yaml` 로 이전, package.json "pnpm" field 제거, workflow 12개 pnpm `version: 10` → 12. **lockfile 무변경** (lockfileVersion 9.0 을 pnpm 10.34.9 / 12.26.0 둘 다 `--frozen-lockfile` 로 수용 — scratch 복사본 실측). `verifyDepsBeforeRun: false` 우회 제거 (설정이 보이니 검사 통과).
**함정 (실측)**: pnpm 12 는 `onlyBuiltDependencies` 도 무시하고 `allowBuilds` 맵을 읽으며, 목록에 없는 빌드 스크립트는 install **오류** (`ERR_PNPM_IGNORED_BUILDS`: sharp ×2, unrs-resolver). → 두 키를 같이 두고 unrs-resolver 는 `false` 명시 (pnpm 10 도 안 돌리던 것). notify-workers.yml 의 `pnpm node X > buckets.json` 은 `node X` 로 교체 (pnpm 출력이 stdout JSON 에 섞일 위험 제거).
**보류 조건 해소 근거**: 원래 "R6 해소 후" 였으나 lockfile churn 0 이라 충돌 표면 없음 + batch-push.sh 가 회전마다 rebase 후 push.
**잔여**: `pnpm search` built-in shadow 는 pnpm 12 동작이라 그대로 — `pnpm run search` 유지.

## [DONE 2026-12-10] batch push 지연으로 로컬 fix 가 origin 기준 자동화에 미반영 — daily-ingest CI 매일 재발 (cycle 1609 fix-incident 진단, 2026-11-09)

**해소 (2026-12-10, 사용자 세션)**: 로컬 20 커밋 push (`3a8fedff`, CI 5종 green) → stale auto-ingest PR 41건 (#≤6114) close + 브랜치 삭제. 재발 방지: 허브 회전 끝 자동 1회 push (`~/.develop-cycle-hub/batch-push.sh`, watch.sh end-of-batch 호출) — 로컬 커밋이 며칠씩 origin 에 미도달하는 구조 자체를 제거.

**상태**: 🟡 근본 원인 해소 (2026-12-07 `06ccd31b` merge 로 `727642ed` origin 반영 → 12-08 이후 daily-ingest PR 정상 머지). **잔여 = 사용자 batch push 후 PR 41건 close**.
**후속 (cycle 1626, 2026-12-10)**: 그 사이 auto-ingest PR **41건** (#5030 10-23 ~ #6114 12-07) 이 CI 실패로 open 누적 — 경보 0. update-branch 불가 (cross-update 가 기존 entry 를 수정해 대량 충돌). → 신규 파일만 local main 에 구출: **scout 71 + journal 092~095 4 = 75건 import** (MDX/Mermaid 1131 검증 통과, lint clean). **gap-pull 74건은 skip** — PR 미머지로 coverage 가 안 바뀌어 같은 갭을 매일 재충전한 근사 중복 (예: `multi-agent-system-design-patterns-*` 5종). 브랜치는 origin 에 남아 있어 필요 시 복구 가능. cross-update(역방향 connections) 1191건도 미반영.
**Action (사용자)**: batch push 후 `gh pr list --state open --json number,headRefName --jq '.[]|select(.headRefName|startswith("auto-ingest/"))|.number' | xargs -I{} gh pr close {} --comment "cycle 1626: scout/journal 신규 파일 main 구출 완료, gap-pull 은 중복으로 skip" --delete-branch`.
**재발 방지**: `daily-ingest-geeknews.yml` 에 `Stale auto-ingest PR alert` step 추가 — 생성 2일 초과 open auto-ingest PR 존재 시 inbound issue 1건 유지 (중복 시 comment).
**What**: local main 이 origin/main 대비 151 커밋 ahead(push 미반영, 2026-12-05 cycle 1622 실측) / origin/main 은 local 대비 2029 커밋 ahead(별도 divergence, 기존 P0 "git 히스토리 유실" 항목과 같은 뿌리). 이 106건 중 cycle 1603 fix(`727642ed`, `coverage-analyzer.test.mjs` 날짜 하드코딩 제거)가 포함되어 있으나 origin 에 미도달.
**영향(실측)**: `daily-ingest-geeknews.yml` 이 매일 origin/main 기준으로 새 브랜치를 생성 → origin 에 없는 fix 때문에 **동일 assertion 으로 매일 CI fail** 확인. 현재 열린 Daily Ingest PR #5693(11-08)/#5644(11-07)/#5635(11-06)/#5589(11-05) 전부 `test-and-build` fail (`coverage-analyzer.test.mjs > empty 카테고리 gapScore 가장 높음` — `expected 1 to be +0`). "고쳤다"는 로컬 git log 만으로는 신뢰 불가 — origin 반영 여부까지 확인해야 실제 해소.
**Action (사용자 영역)**: batch push 시점에 자동 해소 예정 (추가 코드 수정 불필요). push 전까지는 daily-ingest PR 들의 CI red 는 예상된 noise — 재조사 불필요.
**관련**: `docs/solutions/ci-github-actions/2026-11-09-unpushed-fix-recurs-on-origin-based-branches.md` (신규, 재발 탐지 체크리스트 포함)

## [DONE 2026-12-10] moneyball prod 6주 고정 + 신규 배포 즉시 실패 (cycle 1625 진단, 2026-12-08~) — 402 후속 phase

**해소 (2026-12-10, 워커 측 확인)**: 원인 2단계. ① `apps/moneyball/vercel.json` `ignoreCommand` 394자 → Vercel schema 256자 제한 위반으로 빌드 시작 전 실패 ("0초 failure" 실체, 402 차단에 가려져 있다가 해제 후 노출) → 로직을 `vercel-ignore.sh` 로 분리 + 256자 guard test (#3265). ② 이후 CANCELED 는 `.deploy-hold` 배치 보류 장치의 설계된 동작 → 워커 cycle 4310 이 hold 해제 (#3272), prod `088b683`→`35400c3`, 라우트 200·캐시 HIT 확인. 허브 측 추가 작업 없음.

**상태**: 🔴 OPEN — 사용자 Vercel 확인 필요 (hub 는 vercel 인증 없음).
**실측 (cycle 1625, 2026-12-10)**: 402 `DEPLOYMENT_DISABLED` 는 **해소** (`curl /api/version` → 200). 그러나 서빙 sha = `48effc5` (2026-10-26, 차단 직전 마지막 성공 배포) — main 대비 **1272 커밋 뒤처짐**. 12-08 부터 배포가 다시 생성되지만 8건 전부 생성과 같은 초에 failure (빌드 미실행, 사람/bot 커밋 무관). 허브 배포는 정상 → moneyball 프로젝트 단위 문제.
**Action (사용자)**: `npx vercel login && npx vercel inspect dpl_2pAQ1mfgJ5K7sv6JFZ7PY9GCLFm9 --logs` 또는 대시보드 → moneyballscore → 실패 배포 사유 확인 (paused 프로젝트 / 한도 / 설정 추정).
**관련**: `docs/solutions/monitoring/2026-12-10-moneyball-vercel-deploy-instant-fail-stale-prod.md`. inbound 15건 close (cycle 1625).

## [DONE 2026-12-10 cycle 1625 — 402 해소, 위 P0 로 이관] Vercel 계정 전체 배포 차단 (moneyball + 허브 동시) (cycle 1598 진단, 2026-10-27~)

**상태**: 🔴 OPEN — 사용자 결제/billing 확인 긴급 필요 (hub 자율 해결 불가 영역).
**실측**: `curl https://moneyballscore.vercel.app/api/version` → `HTTP 402 Payment required / DEPLOYMENT_DISABLED`. 루트(`/`)도 동일. 2026-10-27 13:22 KST 경 시작, cycle 1602(2026-11-02 08:22 KST) 재확인 시점까지 **6일 이상 미해소**.
**영향**: `health-alert`/`deploy-drift-alert`/`runtime-error-alert`/`heartbeat-stale`/`mlb-schedule-status-backfill` cron 전부 반복 실패 → inbound issue 누적 32건 fan-out, 전부 close 처리 (본 문서로 수렴): cycle 1598 7건(#5184,#5186,#5187,#5233~#5236) + cycle 1602 25건(#5185,#5240,#5241,#5292,#5293,#5348,#5352~5354,#5356,#5357,#5360,#5363~#5365,#5409~5413,#5416~5420).
**🔴 신규 확인 (cycle 1602, 2026-11-02): 허브 자신도 영향권** — 허브 레포 PR #5424(`🔭 Daily Ingest`) CI 의 Vercel check 가 `Account is blocked` (링크: vercel.com/knowledge/why-is-my-account-deployment-blocked) 로 FAIL. moneyball 프로젝트 단독 billing 문제가 아니라 **Vercel 계정 전체**가 차단된 것으로 범위 확대 확인. 허브 자체 배포/PR 머지 파이프라인도 영향받을 수 있음.
**Action (사용자 영역, 긴급)**: Vercel 계정 대시보드(프로젝트 단위 아님 — Account/Billing 전체) 에서 결제 수단 실패 또는 사용량 한도 초과 확인 + 해소. hub 는 외부 SaaS 결제 자율 처리 금지 (비용 가드 룰).
**관련**: `docs/solutions/monitoring/2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md`, `docs/solutions/ci-github-actions/2026-05-07-billing-block-all-workflows-blocked.md` (유사 account-wide 차단 패턴, 5개월 전 1건 선례)

**업데이트 (cycle 1600, 2026-10-30)**: 여전히 미해소, inbound+incident OPEN 11건으로 재증가(cycle 1598 close 처리 후 health-alert/deploy-drift-alert/heartbeat-stale/runtime-error-alert 각 재발 #5352/#5353/#5354/#5356/#5357 등). 다음 사이클 worker-incident-triage 권장 (backlog guard 1차조건 ≥10건 충족).
**업데이트 (cycle 1602, 2026-11-02)**: inbound+incident OPEN 20건까지 재증가 후 25건 close 처리. 6일째 미해소 + 허브 자체 영향 확인으로 심각도 상향. 자동화 루프는 fan-out 억제만 가능 — 근본 해소는 전적으로 사용자 billing action 대기.

**업데이트 (cycle 1601, 2026-10-31)**: 계속 미해소, inbound+incident OPEN 15건으로 추가 재증가(#5360/#5363/#5364/#5365 등 신규). 4일+ 지속 중 — 본 사이클은 skill-evolution 마커 강제 발화로 처리 보류, next_recommended_chain=worker-incident-triage 재차 carry-over.
**업데이트 (cycle 1604, 2026-11-04)**: `curl /api/version` 재확인 → 여전히 402 DEPLOYMENT_DISABLED, **8일+ 미해소**. inbound+incident 11건 재누적 → 전부 close 처리(#5481/#5482/#5483/#5484 incident 4종 + #5474 raw + #5425~5428 동일 4종 재재발분). 별도로 CI 플레이크 중복 3건(#5441/#5442/#5453, combo-check-data flake — moneyball fix 8906d3b3 기해소)도 close. 패턴 완전 고착화 — 사용자 billing 조치 전까지 매 사이클 자연 재누적 예상.
**업데이트 (cycle 1608, 2026-11-08)**: 여전히 미해소, **12일+ 미해소**. inbound+incident+raw 14건 재누적(3~4일간) → 전부 close 처리(incident #5512/#5513/#5514/#5515/#5590/#5591/#5592/#5633/#5636/#5637/#5638/#5640 + raw mlb-schedule-status-backfill #5586/#5641). 재발 주기 2~3일 간격 그대로 고착. `docs/solutions/monitoring/` 카테고리 3건 누적 — `_compiled-truth.md` 승격 검토 다음 curate 사이클로 carry-over.
**업데이트 (cycle 1611, 2026-11-11)**: 여전히 미해소, **15일+ 미해소**. inbound 14건 재누적(11/08~11/10) → 전부 close(#5645~5648/#5689/#5694~5696/#5715/#5731/#5732/#5736/#5747/#5748). monitoring-check.mjs 에 fingerprint fan-out 분류 경로 추가 — 다음 triage 부터 `triageInbound(items, {live402})` 로 14/14 자동 분류.
**업데이트 (cycle 1614, 2026-11-14)**: 여전히 미해소, **18일+ 미해소**. inbound 14건 재누적(11/11~11/13) → 전부 close(#5750~5753/#5794/#5798~5803/#5809~5812). fan-out 분류 경로 첫 full dogfood — `triageInbound({live402:true})` 14/14 자동 분류 성공 (수동 0건). 재발 주기 2~3일 고착 그대로 — 사용자 billing 조치 전까지 계속 재누적 예상.

**업데이트 (cycle 1615, 2026-11-16)**: 여전히 미해소, **20일+ 미해소**. inbound 5건 재누적(11/15) → 전부 close(#5827/#5828/#5829/#5830 incident 4종 + #5834 backfill raw). `triageInbound({live402:true})` 5/5 자동 분류. 사용자 Vercel billing 조치 전까지 매 2~3일 재누적 지속.

**업데이트 (cycle 1616, 2026-11-17)**: 여전히 미해소, **21일+ 미해소**. inbound 5건 재누적(11/16) → 전부 close(#5837/#5838/#5839/#5840 incident 4종 + #5847 backfill raw). `triageInbound({live402:true})` 5/5 자동 분류 — fan-out 경로 3번째 full dogfood. solution 체크리스트 `_compiled-truth.md` 승격 항목 완료 처리 (cycle 1610 패턴 #3 기반영 확인).

**업데이트 (cycle 1618, 2026-11-19)**: 여전히 미해소, **23일+ 미해소**. inbound 9건 재누적(11/17~11/18) → 전부 close(#5848~5851/#5861/#5862/#5870/#5871 incident 8건 + #5857 backfill raw). `triageInbound({live402:true})` 9/9 자동 분류 — fan-out 경로 4번째 full dogfood. 사용자 Vercel billing 조치 전까지 매 2~3일 재누적 지속.

**업데이트 (cycle 1623, 2026-12-06)**: 여전히 미해소, **40일+ 미해소** (`curl /api/version` → 402 DEPLOYMENT_DISABLED 재확인). 사이클 공백 11일간(11/26~12/05) inbound 52건 재누적 → 전부 close: vercel-402 family 44건 (`triageInbound({live402:true})` 44/44 자동 분류 — fan-out 경로 8번째 full dogfood, 누적 106/106 수동 0건) + claude-cli-token 7건 (#5902 선례 — Auto-publish 12/04~12/05 연속 success, monitor false-positive) + #6004 허브 auto-ingest self-report 1건 (GitHub API transient 504, 재발 0). 공백 11일 = 52건 — "사이클 간격 1일 = 4~5건 하한" 선형 비례 3회째 재현.

**업데이트 (cycle 1621, 2026-11-25)**: 여전히 미해소, **29일+ 미해소** (`curl /api/version` → 402 재확인). inbound 5건 재누적(11/24 하루치) → 전부 close(#5937/#5938/#5939/#5940 incident 4종 + #5966 backfill raw). `triageInbound({live402:true})` 5/5 자동 분류 — fan-out 경로 7번째 full dogfood (누적 62/62 수동 0건). "사이클 간격 1일 = 4~5건 하한" 2회 연속 재현.

**업데이트 (cycle 1620, 2026-11-24)**: 여전히 미해소, **28일+ 미해소** (`curl /api/version` → 402 재확인). inbound 5건 재누적(11/23 하루치) → 전부 close(#5924/#5925/#5926/#5927 incident 4종 + #5936 backfill raw). `triageInbound({live402:true})` 5/5 자동 분류 — fan-out 경로 6번째 full dogfood (누적 57/57 수동 0건). 4종 cron 매일 발화 구조라 사이클 간격 1일이면 4~5건 재누적이 하한.

**업데이트 (cycle 1619, 2026-11-23)**: 여전히 미해소, **27일+ 미해소** (`curl /api/version` → 402 재확인). 사이클 공백 5일간 inbound 19건 재누적(11/19~11/22) → 전부 close(incident 4종×4일 #5874~5877/#5891~5894/#5903/#5904/#5906/#5907/#5917/#5921~5923 + backfill raw #5884/#5905/#5918). `triageInbound()` 19/19 자동 분류 — fan-out 경로 5번째 full dogfood (누적 52/52 수동 0건). 별도: claude-cli-token-dead 2건(#5883/#5902)은 #4725 선례로 close (Auto-publish 11/19~11/22 4회 연속 success 확인).

## [DONE 2026-10-21 cycle 1591] moneyballscore `/api/health` 지속 장애 — RESOLVED

**상태**: ✅ DONE — cycle 1591 실측 재확인: `/api/health` = `{"status":"healthy","overall":"ok"}`, supabase/pipeline/kbo_api/deploy_alias 4개 체크 전부 ok (2026-10-20T23:23:59Z). 2026-10-14 07:47 KST 부터 시작된 장애 (최대 ~7일 지속) 자연 해소 확인.
**처리**: fp 계열 중복 inbound issue 전부(deploy-drift-alert #4632/#4640/#4724/#4809, health-alert #4617/#4643, heartbeat-stale #4626/#4642) + 무관 fp 3건(#4641 hub self-report 전송 GraphQL 5xx 일시 장애, #4725 blog-autopilot 주간 한도 자연 리셋, #4880/#4732 moneyball combo-check-data.test.ts flaky timeout — solution 기록 `docs/solutions/ci-github-actions/2026-10-21-moneyball-lotto-combo-check-test-timeout.md`) 전부 close (cycle 1591 worker-incident-triage, 12건 batch 분류).
**잔여 근본원인 미상**: 무엇이 해소시켰는지(moneyball 자체 fix / Supabase 측 복구 / Cloudflare 게이트웨이) 확인 불가 — hub read-only PAT 한계. 재발 시 신규 fp 로 별도 issue 생성됨.
**관련**: `docs/solutions/monitoring/2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md`

## [CLOSED 2026-12-10 cycle 1639 — 복구 불가 확정, 재작업으로 대체] git 히스토리 유실 발견 — curate 22개 배치 (cycle 1568까지) + 다수 content 커밋 orphan 상태 (cycle 1574 진단, 2026-10-02)

**종결 근거 (cycle 1639 실측)**: 복구 원천 3곳 모두 소실 — (1) 안전 태그 `pre-r6-20260926-0823` 는 구 PC 로컬 태그였고 2026-12-09 PC 이전 때 옮겨지지 않음 (현 PC `git tag -l 'pre-r6-*'` = 오늘 태그 1개뿐, `git ls-remote --tags origin` pre-r6 0건). (2) `f55a67b1` 객체 로컬 부재 + GitHub API `No commit found` (origin 에 push 된 적 없음). (3) 당시 cycle_state JSON(1496~1568) 은 남아 있으나 아카이브한 slug 목록은 기록하지 않음 (curate cycle 전체에서 slug 언급 9건뿐). 구 PC 는 retire 완료. → 사용자 결정 항목 (1) cherry-pick 은 더 이상 선택지가 아님. 유실된 결정의 기준(confidence 1 draft + JIT 0 hit + 범용 boilerplate / slug 중복)은 남아 있어 이후 curate 가 다시 적용 중: archived 0(cycle 1574) → 70(cycle 1639), cycle 1635 근사 중복 생성 차단 + 1638/1639 Near-Dup 40→0쌍. 재발 방지는 batch-push.sh (안전 태그 → rebase, reset 없음) 로 diverged 기간이 하루 이내로 줄어 구조적으로 해소. 남는 교훈: **로컬 안전 태그는 장비 교체에 살아남지 못함** — 장기 보존이 필요한 복구 단서는 cycle_state 에 커밋 해시+slug 목록으로 남길 것.

**상태 (원문)**: 🔴 OPEN — 사용자 확인/복구 전략 결정 필요.
**What**: `main`(local+origin 둘 다)에 `git merge-base f55a67b1 HEAD` = `30373381` (2026-08-10 Daily Ingest #3175). 그 이후 분기된 `f55a67b1` 쪽 182 커밋(content 49 / policy 70 / data 55 / fix 4 / feat 3 / memory 1) 은 local main 에도 origin/main 에도 없음 — 오직 `pre-r6-20260926-0823` 안전 태그(cycle 1514 이후 도입된 diverged 자동 안전망)로만 보존됨. 실제 origin/main 최신(`9858b051`)·local main 최신(`25d9f02c`, cycle 1573) 양쪽 다 이 커밋들을 조상으로 갖지 않음 — 즉 어느 시점에 `reset --hard` 류로 history 가 되감긴 뒤 그 상태가 origin 에도 push 된 것으로 추정 (cycle 1496/1514 당시 발견된 사고와 같은 패턴, 발생 시점은 미상 — 2026-09-26 이후 ~ 현재 사이).
**유실 content (예시, 전체는 `git log --oneline 30373381..f55a67b1` 로 확인)**: curate archived-status batch 1~22 전부(cycle 1496~1568, 에이전트/하네스/프롬프트 중복·추측성 엔트리 아카이브), worker-incident-triage 문서화 다수, CHANGELOG 0.9.163~0.9.168 + "cycles 1499-1531 backfill" catch-up, isolated-node 정리(cycle 1496), duplicate 엔트리 정리 다수.
**영향**: 현재 `content/` 트리의 `status: archived` 엔트리 수 = 0 (이번 cycle 1574 에서 qwen 3건 추가해 3건 — 사실상 "1st batch" 부터 재시작 상태). 위키 lint stale(609)/JIT-unused(540) 수치가 실제보다 부풀려져 있을 가능성 높음 (유실된 22개 배치 분량 약 80~100여 건이 원래는 archived 였어야 함).
**Action (사용자 영역)**: (1) `pre-r6-20260926-0823` 태그에서 49건 content 커밋 cherry-pick 복구 여부 결정 — 현재 main 과 같은 파일 건드린 경우 충돌 가능성 있어 자동화 X. (2) 재발 방지책 (reset --hard 전 안전 태그 확인 습관화는 이미 cycle 1514 이후 SKILL 에 반영됨 — 이번 건은 그 안전망이 실제로 유실 자체는 못 막고 '증거 보존'만 한 사례).
**관련**: `~/.claude/skills/develop-cycle-hub/SKILL.md` "diverged 감지 시 안전 태그 자동 박제" 섹션 (cycle 1514 evidence) — 동일 메커니즘이 이번 발견의 유일한 복구 단서였음.
**추가 증거 (cycle 1584, curate)**: issue #3129 (cycle 1469, 2026-08-01 close)가 "OUTLIER_MARGIN 0.03→0.05 상향 적용" + "`infrastructure/*` 4건 → `frontend-ai/*` 재분류 완료"를 주장했으나, issue #4001 (2026-10-02 report)에서 동일 4개 엔트리가 다시 `infrastructure` 아래 출현 + `scripts/category-rebalance.mjs` 의 `OUTLIER_MARGIN` 기본값이 여전히 `0.03`으로 확인 — git blame 상 0.05로 바뀐 커밋 자체가 존재한 적 없음. cycle 1469 는 Aug 10 merge-base(`30373381`) **이전** 시점이라 본 P0 가 설명하는 1496~1568 유실 구간과 별개 — 더 이른 시점(또는 별도) reset 사고로 추정, 정확한 발생 시점 미상. **cycle 1584 조치**: 두 항목 모두 복구 완료 (margin 0.05 재설정 + 4개 엔트리 frontend-ai 재이동 + connections 참조 갱신 + manifest/embeddings 재생성). "완료" 주장은 git log/실제 상태 대조 없이는 신뢰 금지 재확인 (SKILL.md 실패모드 표 "SE 완료 주장이 실제로 커밋 안 됨" 패턴과 동일 구조, curate 영역에서도 재발 확인).

## [P2] 카테고리 taxonomy 통합 여부 — harness-engineering/context-engineering/infrastructure 경계 불명확 (cycle 1469 최초 제기, cycle 1584 재확인)

**상태**: 🟡 OPEN — 사용자 결정 영역 (대량 재분류는 가치 파괴 리스크, taxonomy 레벨 결정 필요).
**What**: `wiki-category-health-rebalance-decision-framework` 기준 cross-category similarity — `harness-engineering`↔`context-engineering` 0.993, `infrastructure`↔`harness-engineering` 0.991~0.996 (cycle 1469/943/2026-06-02 N=268 측정부터 지속). issue #4001 (827 entries, 2026-10-02) 재측정에서도 동일 패턴 — outlier 532건 중 대다수가 개별 오분류가 아니라 이 3개 카테고리의 의미적 중첩(코퍼스 성장에 따른 자연 침식)으로 확인.
**정정 (cycle 1755, 2026-12-17)**: 532건은 계산 오류로 부풀려진 값 — 자기 카테고리만 불리한 방식으로 재고 있었다. 같은 기준으로 재면 820개 중 차이 0.02 초과 1건, 0 초과 349건(43%). 겹침 자체는 사실이지만 "코퍼스가 커져서 침식됐다" 는 근거는 없다.
**Action**: 3개 카테고리 머지(하나를 다른 것의 하위로 통합) 여부 — taxonomy 설계 결정이라 자동화 범위 밖. 보류 중에는 월간 보고가 차이 큰 순 상위 20건만 싣는다 (cycle 1755, 임계값 방식 폐기).
**cycle 1584 조치**: 명백한 오분류 4건만 개별 이동 (`infrastructure/*` → `frontend-ai/*`: react-useoptimistic, css-container-queries, typescript-satisfies, zod-v4-runtime) + issue #4001 close.

## [P2] 허브 무인 회전이 격리 없이 실행됨 (cycle 1767 진단, 2026-12-18)

**상태**: 🟡 OPEN — 사용자 결정 영역 (실행 환경 변경, 잘못 좁히면 회전이 멈춤).
**What**: `watch.sh`·`daily-fire.sh` 가 `claude --dangerously-skip-permissions` 를 샌드박스 없이 실행한다. 공식 문서는 이 옵션을 항상 컨테이너·VM·sandbox runtime 안에서 쓰라고 안내한다. 회전 세션은 외부 글에서 온 이슈 본문을 읽으므로, 그 안의 지시가 먹히면 이 장비의 모든 파일과 토큰에 닿는다.
**실측 (2.1.352)**: `sandbox.enabled` 만 켜면 무인 모드에서 허용하지 않은 호스트 연결과 밖에서 재실행이 그대로 통과. `allowUnsandboxedCommands: false` + `network.strictAllowlist: true` 까지 켜야 막힘.
**선택지**: (a) 회전 세션에만 `--settings` 로 엄격 설정 — 작지만 파일 도구·훅은 여전히 밖 / (b) `srt claude` 로 전체 프로세스 격리 — 범위가 넓지만 베타. 둘 다 gh·pnpm·Vercel·Gemini 호스트와 `~/.develop-cycle-hub`, 스킬 폴더 쓰기를 허용 목록에 넣고 하루 돌려 봐야 한다.
**관련**: `content/agents/ai-agent-harness-security-sandboxing-external-control.mdx`

## [P2] 워커 보안 — PII 스크러빙/접근키/OAuth 토큰 관리 재점검 (scout-idea 4건 누적, cycle 1576)

**상태**: 🟡 OPEN — 사용자 결정 영역 (워커 리포 `moneyballscore`/`blog-autopilot` 코드 변경, hub 권한 밖).
**What**: 2026-09-07~09-14 사이 8일간 보안 관련 scout-idea 4건 연속 생성 — #4181(Sentry PII 스크러빙), #4190(PII 보안 정책 재점검), #4195(내부 통제/접근키 관리), #4203(Blogger API OAuth 토큰 관리). 전부 실제 외부 유출 사고 기사(강남언니/티빙/Revolut) 를 트리거로 삼은 패턴 — 추측성이 아니라 "유사 사고가 우리 워커에도 날 수 있다" 류 반복 경보.
**Action**: moneyballscore(PII/접근키) + blog-autopilot(OAuth 토큰) 양쪽 워커에서 현재 secrets/PII 핸들링 실태 점검 — Sentry breadcrumb에 raw PII 포함 여부, GH Actions secrets 로테이션 주기, Blogger OAuth refresh token 저장 위치 확인.
**JIT search 확인**: 기존 위키에 XPIA/공급망 보안 엔트리는 있으나 워커 운영 PII/토큰 관리 전용 엔트리 없음 — 신규 영역.
**추가 누적 (cycle 1582)**: #4290(LLM 연동 대화 데이터 유출 방지, moneyballscore) + #4307(Sentry PII 스크러빙, moneyballscore — #4181 과 동일 테마 재발) 2건 추가 — 동일 보안 경보 patttern 지속 재발 중. 누적 6건.
**추가 (cycle 1586)**: #4419(blog-autopilot 계정 비밀번호/OAuth 토큰 관리 전반 재검토) — 동일 테마 재발, 누적 7건. 보안 scout-idea 가 2주+ 간격으로 계속 재생성되는 패턴 확정 — 실제 점검 완료 전까진 재발 지속 예상.
**추가 (cycle 1606)**: #5478(blog-autopilot OAuth 토큰/환경변수 보안 저장 강화) + #5477(moneyballscore 환경변수/PII 관리 보안 강화) — 동일 테마 재발, 누적 9건. 10일+ 간격으로도 계속 재생성 — 패턴 고착.
**추가 (cycle 1629)**: moneyballscore #6022/#5919/#5825/#5991/#5479 5건 → 대표 #5835 로 close 통합, 누적 14건. **대표 이슈 앵커 원칙 (cycle 1629)**: scout dedup(cycle 1627)은 **open** 백로그만 참조 → 테마 전부 close 시 앵커 소실로 재생성. 그래서 테마당 대표 1건은 open 유지, 나머지만 `Duplicate of #앵커` 로 close.

## [P2] moneyballscore DB 백업 없음 — 워커 DB 백업/복구 검증 (scout-idea 3건, cycle 1576 → cycle 1716 실측)

**상태**: 🟡 OPEN — 사용자 결정 영역 (워커 코드 + 새 secret 또는 외부 저장소 필요). 앵커 이슈: #6214 (open 유지).
**실측 (2026-12-15, cycle 1716)**:
- **blog-autopilot — 해결됨.** `scripts/backup-db-git.sh` 가 launchd(`com.user.blog-db-backup`, 매일 08:30)로 `blog.db` SQL dump 를 비공개 리포 `blog-autopilot-db-backup` 에 push. 오늘 08:30 백업이 원격까지 올라간 것 확인 (2342715). 복원 리허설 1회 수행: dump → 새 DB 복원 → `integrity_check` ok, 테이블 5/5·인덱스 13/13, 5개 테이블 행 수 원본과 전부 일치 (`published_posts` 2120). 남은 빈칸: 리허설이 자동이 아님 (이번이 첫 수행 기록), `data/content.db` 는 백업 대상 아님.
- **moneyballscore — 백업 없음.** 워커 레포에 백업·dump 스크립트와 워크플로 0건 (마이그레이션 54개 규모의 Supabase DB). 워크플로 secret 은 `SUPABASE_SERVICE_ROLE_KEY`·URL 뿐이라 `pg_dump` 를 돌리려면 DB 접속 문자열 secret 이 새로 필요. Supabase 쪽 자체 백업 여부(요금제)는 허브에서 확인 못 함.
**Action (moneyballscore)**: ① Supabase 대시보드에서 요금제·자동 백업 유무 확인 ② 없으면 주 1회 dump → 비공개 리포 (blog-autopilot 과 같은 방식, S3 불필요) + 복원 후 행 수 비교까지. 원본 기사 도구(backupdrill, #6214)는 S3 버킷 전제라 그대로 도입할 필요는 없음.
**이력**: #4186·#4187 (cycle 1576, Databasus 기사) → #6214 (cycle 1716, backupdrill 기사). 당시 "두 워커 모두 확인 안 됨" 이던 것을 이번에 실측으로 갈랐다.

## [P2] 자동 발행 스팸방지법 준수 점검 — 2026-10 시행 (scout-idea #4196, cycle 1576)

**상태**: 🟡 OPEN — 시한 임박 (원본 기사: 불법스팸 발송/방치 사업자 매출액 최대 6% 과징금, 2026년 10월 시행 예정 — 오늘 2026-10-04 이미 시행월 진입).
**What**: blog-autopilot 자동 발행 콘텐츠가 스팸성 분류 기준(과도한 SEO 키워드 반복, 자동 발행 빈도 등)에 저촉 소지 있는지 미점검.
**Action**: blog-autopilot 발행 정책 — 발행 빈도/콘텐츠 품질 기준이 신규 규제 기준 대비 안전한지 사용자 확인. 과징금 리스크 실존 사업(실명 운영) 이면 우선순위 상향 검토.

## [P2] blog-autopilot self-hosted runner 보안 종합 재검토 (scout-idea 3건 통합, cycle 1581)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` + home-mbp 머신 설정 변경, hub 권한 밖).
**What**: #4237(종속성 보안 감사) + #4244(샌드박싱 구현) + #4255(보안 아키텍처 재검토) — 8일 내 동일 테마 3건 연속 생성. 트리거 기사(GLM 코딩 에이전트 ZCode 가 사용자 모르게 Git 이력 업로드)는 self-hosted runner 가 보유한 전체 git 이력 + OAuth 토큰 무단 유출 리스크를 가리킴.
**Action**: home-mbp self-hosted runner 작업 디렉토리 격리 수준(Docker/VM 샌드박싱 여부) + 설치된 Action 의존성 공급망 검증 여부 확인. 최소한 "현재 runner 가 임의 PR 코드를 실행할 수 있는가" 1차 점검.
**JIT search 확인**: 기존 위키에 runner rename/config 교훈(playbook-journal-008)은 있으나 샌드박싱/공급망 보안 전용 엔트리 없음 — 신규 영역.
**추가 (cycle 1582)**: #4308(워크트리 임시 파일 자동 정리) — 같은 self-hosted runner 영역 경미한 위생 이슈, 본 종합 재검토 항목에 통합.
**추가 (cycle 1606)**: #5588(blog-autopilot SSH 취약점 긴급 점검) + #5510(blog-autopilot 셀프 호스팅 러너+종속성 보안 강화 — #4237/#4244/#4255 재탕) + #5476(blog-autopilot OS 커널 취약점 CVE-2026-98432 긴급 패치) + #5475(moneyballscore 동일 CVE-2026-98432 Linux TCP 패치 — 양쪽 워커 동시 영향) + #5350(blog-autopilot macOS self-hosted runner Git 인증서 신뢰 문제) 5건 추가, 누적 9건. **신규 wiki 엔트리 작성**: `/wiki/infrastructure/self-hosted-runner-security-hardening-checklist` — 샌드박싱/OS 패치 모니터링/SSH 설정/git cert trust 4개 축 재사용 체크리스트로 통합 (cycle 1606, explore-idea). 실제 적용 여부 확인은 여전히 워커 리포 작업이라 hub 권한 밖, 체크리스트 자체는 hub 자산으로 즉시 사용 가능.
**추가 (cycle 1629)**: #6023/#6015/#5992/#5908/#5858/#5844/#5691/#5690/#5190 9건 → 대표 #6014(러너 환경 견고화·보안) 로 close 통합, 누적 18건. 보안 외에 TCP 속도/커널/메모리 누수 등 **가용성** 변주 포함. **대표 이슈 앵커 원칙 (cycle 1629)**: scout dedup(cycle 1627)은 **open** 백로그만 참조 → 테마 전부 close 시 앵커 소실로 재생성. 그래서 테마당 대표 1건은 open 유지, 나머지만 `Duplicate of #앵커` 로 close.

**추가 (cycle 1633)**: #6131(Hetzner 의 Better Stack 차단 위협 기사 — 호스팅 업체 일방 차단/모니터링 트래픽 오인 리스크) → 대표 #6014 로 close 통합, 누적 19건. 가용성 변주 연장선.

## [P3] blog-autopilot 발행 추적/로그 정확성 + SEO 데이터 해석 (scout-idea 앵커 2개, cycle 1633)

**What**: #6113(CDN 로그로 실사용자/봇 트래픽 분리) + #6117(발행 내역 서명 영수증·추적 메타데이터) → 대표 #6002(자동 발행 추적 정확성) 로 close 통합. #5845(백링크 데이터 소스 불일치) → 대표 #5872(AI Overviews 시대 콘텐츠 전략) 로 close 통합.
**Why**: 1629 통합 이후 신규 유입 3건 중 2건이 "발행 추적 SQLite 의 신뢰도" 변주 — 같은 테마가 열흘 간격으로 재생성. 교차-워커 쌍(#5823/#5824, #5642/#5643, #5422/#5423)은 dedup 이 워커별 판정이라 통합 X (각 워커 앵커).
**Action**: blog-autopilot 세션에서 발행 추적 테이블의 봇/실사용 구분 컬럼 + 발행 이벤트 무결성(해시) 필요 여부 1회 점검 후 #6002 close.

## [P3] moneyballscore KBO 스크래퍼 봇 차단 방어/캐싱 취약점 점검 (scout-idea 2건 통합, cycle 1581)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore` 코드 변경, hub 권한 밖).
**What**: #4208(캐싱 취약점+봇 방어) + #4251(차단 방어 로직) — 둘 다 KBO 공식 사이트 스크래퍼의 외부 차단/오남용 리스크 테마. 현재 재시도/지연/User-Agent 순환 등 방어 로직 존재 여부 미확인.
**Action**: moneyballscore 스크래퍼 코드에 차단 대응 로직(backoff, UA rotation, 대체 소스) 존재 여부 확인. 실제 차단 발생 이력 없으면 우선순위는 낮음 — 선제 점검 수준.
**추가 (cycle 1586)**: #4520(KBO 데이터 수집 파이프라인 외부 서비스 장애 대응 강화) — 같은 "외부 데이터 소스 비가용" 테마(차단 vs 다운이지만 재시도/대체소스/알림 대응 로직은 동일 영역). 본 항목에 통합. 점검 시 함께 확인: 재시도 로직 + Sentry 알림 강화 + silent failure 방어.
**추가 (cycle 1589)**: #4728(웹사이트 AI 에이전트 차단 보편화 기사 트리거 — KBO 공식 사이트 스크래퍼 블록 가능성 재점검) — 동일 "외부 사이트 접근 차단 방어" 테마 재확인, 본 항목에 통합 (누적 3건).

## [P2] 양쪽 워커 Git Post-Checkout Hook 보안 감사 (scout-idea 2건 통합, cycle 1582)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore`/`blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #4301(moneyballscore) + #4302(blog-autopilot) — 같은 날 양쪽 워커에 동일 테마 동시 생성. post-checkout hook 이 임의 코드 실행 지점이 될 수 있다는 공급망 리스크 경보로 추정.
**Action**: 양쪽 리포의 `.git/hooks/post-checkout` 또는 관리 스크립트가 외부 입력 없이 신뢰 가능한 고정 명령만 실행하는지 확인. self-hosted runner 보안 재검토 항목(위)과 연계 점검 권장.
**JIT search 확인**: 기존 위키/solution 에 git hook 보안 전용 엔트리 없음 — 신규 영역.

## [P3] moneyballscore KBO 데이터 파이프라인 품질/시계열 처리 종합 재검토 (scout-idea 5건 통합, cycle 1582)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore` 코드 변경, hub 권한 밖).
**What**: #4260(오류 데이터 방어 강화) + #4269(DB 타임존 처리) + #4400(타임스탬프 정교화/드리프트 방지) + #4404(패턴 탐지/예측 모델 고도화) + #4405(파이프라인 견고성/시계열 분석 강화) — 2026-09-26~10-09 2주 동안 KBO 데이터 품질/시계열 테마로 scout-idea 5건 연속 생성. 서로 상당 부분 중복(타임존/타임스탬프/드리프트 = 사실상 한 주제의 변주) — scout 자체가 같은 영역을 반복 재생성 중.
**Action**: 1회 종합 점검으로 처리 권장 — DB 타임존 일관성 + 결측/이상치 방어 로직 + 예측 모델 입력 데이터 품질을 한 번에 감사. 개별 이슈 5건 각각 대응 X.

## [P3] 신규 인프라 기술 도입 평가 — Cloudflare 이벤트 스트림 (scout-idea 2건 통합, cycle 1582)

**상태**: 🟡 OPEN — 사용자 결정 영역 (탐색적, 긴급성 없음).
**What**: #4294(moneyballscore) + #4295(blog-autopilot) — 같은 날 양쪽 워커에 Cloudflare K2 이벤트 스트림 도입 검토 제안. 실제 장애/필요 신호 없이 신기술 소개 기사 트리거로 추정.
**Action**: 현재 두 워커 모두 이벤트 스트리밍 필요성(실시간 처리 요구) 낮음 — 우선순위 낮게 보류, 실제 병목 발생 시 재검토.

## [P3] blog-autopilot AI 생성 콘텐츠 품질/슬롭 방지 (scout-idea 2건 통합, cycle 1582)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #4263('너무 AI 같은' 콘텐츠 방지) + #4297(AI 생성 콘텐츠 슬롭 방지) — 거의 동일 주제 중복 생성. 프롬프트/후처리 단계에서 AI 티 나는 문체 완화 필요성 제기.
**Action**: blog-autopilot 콘텐츠 생성 프롬프트에 후처리(사람 톤 보정) 단계 존재 여부 확인, 없으면 추가 검토.
**추가 (cycle 1589)**: #4726(Suno 작사 스킬 사례 — '부를 수 있는 가사+Style 입력' 프롬프트 구조를 'SEO 친화적 가독성+일관 스타일'로 치환 제안) + #4633(Second Look CLI 로 생성 콘텐츠 포맷/회귀/스크린샷 비교 검증 도입 제안) — 둘 다 "생성물 품질 보장" 테마로 본 항목에 통합 (누적 4건). 전자는 프롬프트 설계 개선, 후자는 발행 전 자동 검증 레이어 — 같은 점검 시 함께 검토 권장.
**추가 (cycle 1593)**: #4812(Qwen3-4B-Instruct deslop 모델 적용 — AI 특유 문체 제거 학습 모델, 로컬 추론 후처리로 적용 가능성) — 같은 "AI 티 제거" 테마 재발, 누적 5건.
**추가 (cycle 1629)**: #6000/#5993/#5964/#5795/#5692/#5634/#5587/#5358/#5349/#5804 10건 → 대표 #5895(품질 자체 개선 로직) 로 close 통합, 누적 16건 — scout 백로그 최다 테마. 사실성(#5494)은 [P2] 사실성 항목 별도 유지. **대표 이슈 앵커 원칙 (cycle 1629)**: scout dedup(cycle 1627)은 **open** 백로그만 참조 → 테마 전부 close 시 앵커 소실로 재생성. 그래서 테마당 대표 1건은 open 유지, 나머지만 `Duplicate of #앵커` 로 close.

## [P2] 워커 Node.js 런타임/공급망 보안 패치 모니터링 체계 (scout-idea 4건 통합, cycle 1593)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore`/`blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #5029(moneyballscore — pwn.watch 통한 Node.js 보안 취약점 상시 모니터링) + #5027(moneyballscore — 2026-10-21 공개 Node.js 런타임 긴급 보안 패치 적용) + #4983(moneyballscore — Node.js/패키지 보안 동향 반영) + #4982(blog-autopilot — 변조된 PyPI LiteLLM 1.107.0 백도어 사례 트리거, self-hosted runner + 의존성 보안 강화) — 2026-10-21~23 3일 내 4건 연속 생성, 전부 "런타임/공급망 보안 패치 즉시 반영" 동일 테마.
**JIT search 확인**: 위키에 이미 상세 엔트리 존재 — `/wiki/infrastructure/npm-pnpm-supply-chain-security-enhancement` (pnpm audit 통합, lockfile integrity 검증, SCA 도구, `--ignore-scripts` 체크리스트 전부 수록). 신규 리서치 불필요, 기존 체크리스트를 두 워커에 실제 적용했는지만 확인하면 됨.
**Action**: 두 워커 CI 에 `npm/pnpm audit --audit-level=high` 게이트 존재 여부 + Node.js 런타임 버전이 2026-10-21 보안 패치 이후 버전인지 확인. 기존 wiki 체크리스트 그대로 적용 가능.
**추가 (cycle 1596)**: #5086(moneyballscore — Node.js HTTP2Shell/Brotli 디코더 취약점 CVE-2026-111497, scout-idea) — 동일 "런타임 보안 패치" 테마 재발, 누적 5건. 실측: 로컬 moneyballscore 클론 Node 버전 = v24.14.1 (engines 필드 미지정, package.json/lockfile 에 별도 brotli npm 의존성 없음 — Node.js 내장 http2/zlib 레벨 이슈로 추정). **Action 보강**: 실제 Vercel 배포/CI 런타임의 Node 버전이 CVE-2026-111497 패치 버전 이상인지 확인 필요 (로컬 버전만으로 배포 환경 보장 안 됨).

## [P3] blog-autopilot Claude API 콘텐츠 생성 비용 최적화 — Brello Scan 방법론 (scout-idea #5028, cycle 1593)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: Show GN "Brello Scan" (AI API 비용 누수 탐지 무료 스캐너) 트리거 — blog-autopilot Claude API 호출 패턴에 비용 누수(중복 호출/불필요 컨텍스트) 있는지 점검 제안.
**JIT search 확인**: 관련 기존 엔트리 다수 (`claude-api-cost-optimization-context-hub`, `claude-code-cost-optimization-strategies`) — 일반 비용 최적화 원칙은 이미 문서화. Brello Scan 자체 도구 적용은 신규.
**Action**: blog-autopilot 파이프라인에 Brello Scan 또는 동등 분석 1회 실행해 실제 누수 존재 여부 확인 후 우선순위 재평가.
**추가 (cycle 1629)**: #5859/#5238/#5982 3건 → 대표 #5728(프롬프트 최적화·캐싱) 로 close 통합, 누적 5건.

## [P2] blog-autopilot LLM 생성 콘텐츠 사실성 검증 강화 (scout-idea #4917, cycle 1593)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: "가짜 통계를 게시해 LLM의 인용을 얻다" 기사 트리거 — blog-autopilot 이 LLM 생성 콘텐츠를 사실 검증 없이 발행 시 허위 정보 유포 리스크. 핵심 가치(신뢰성) 직결이라 P2.
**JIT search 확인**: `/wiki/agents/long-term-agent-behavior-anomaly-detection-response` 에 "사실 검증(Factual Verification)" 레이어 일반론 존재, blog-autopilot 전용 적용 사례는 없음.
**Action**: 현재 발행 파이프라인에 사실성 검증 단계(예: 생성 직후 claim 추출 + 외부 근거 대조) 존재 여부 확인, 없으면 최소 "통계/수치 claim 플래깅" 수준부터 검토.

## [P3] Mercury 3 (확산 기반 LLM) 콘텐츠/분석 엔진 도입 평가 (scout-idea 2건 통합, cycle 1593)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore`/`blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #4811(blog-autopilot — Mercury 3 로 콘텐츠 생성 파이프라인 처리량 개선) + #4810(moneyballscore — Mercury 3 로 KBO 예측 분석 엔진 고도화) — 같은 원본 기사(Mercury 3, 확산 기반 LLM 고속화) 트리거로 양쪽 워커 동시 생성.
**JIT search 확인**: 관련 엔트리(`llm-output-content-quality-validation-extension`, `llm-call-orchestration-reliability-enhancement`) 존재하나 Mercury 3 자체 평가는 신규.
**Action**: Mercury 3 API 공개 여부/가격/Claude API 대비 실익 우선 확인 후 실제 마이그레이션 검토는 그다음 단계 (현 시점은 탐색 수준, 실행 우선순위 낮음).

## [P3] blog-autopilot self-hosted runner 절전 방지 도구 적용 (scout-idea #5091, cycle 1596)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` + home-mbp 머신 설정 변경, hub 권한 밖).
**What**: "맥 잠자기 방지·화면 끄기·잠금을 한곳에서 제어" 도구 기사 트리거 — blog-autopilot self-hosted runner(home-mbp) 가 장시간 워크플로우 중 시스템 절전 진입 시 중단 리스크.
**JIT search 확인**: 기존 "self-hosted runner 보안 종합 재검토" 항목(위 cycle 1581)은 샌드박싱/공급망 보안 테마라 범위 다름 — 절전 방지 전용 엔트리 없음, 신규 영역이나 보안 아님 (가용성 이슈).
**Action**: home-mbp 에 `caffeinate` 등 기존 macOS 내장 도구로 충분한지 우선 확인 (신규 서드파티 도구 설치 전에 `caffeinate -dims` 같은 표준 옵션 검토 — 본 허브 자체도 zero-touch watch.sh 에서 `caffeinate` 이미 사용 중, 동일 패턴 적용 가능성 높음).

## [P3] blog-autopilot Kimi K3.1 (Pro) 콘텐츠 생성 파일럿 도입 검토 (scout-idea 2건 통합, cycle 1596)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #5090(Kimi K3.1 — Artificial Analysis 55점, 파레토 선 위치, Claude API 비교 평가 제안) + #5083(Kimi K3.1 Pro — 100만 토큰 문맥, 3T급 모델, 콘텐츠 생성 고도화) — 같은 모델 계열(Kimi K3.1) 트리거로 3일 내 2건 연속 생성.
**JIT search 확인**: 위키에 허브 자체 harness 용 "Kimi K3" 통합 엔트리는 존재(API 연동/컨텍스트 관리/출력 검증 지표 설계 상세) — 단 대상이 hub Claude Code harness 지, blog-autopilot 콘텐츠 생성 파이프라인 적용 사례는 아님. 아키텍처 원칙(어댑터 계층, 비용/성능 평가 기준)은 재사용 가능.
**Action**: blog-autopilot 콘텐츠 생성 태스크 일부에 Kimi K3.1(Pro) API 시범 적용 — 기존 위키 엔트리의 비용/성능/환각률 평가 기준 그대로 적용해 Claude API 대비 비교. 가격/가용성 우선 확인 후 파일럿 범위 결정.
**일반화 (cycle 1629)**: 모델명만 바뀌는 "대체/신규 LLM 평가" 변주 지속 — #6024(Hetzner Inference)/#5189(GPT-6.1 Terra)/#5727(Fable 5.2) → 대표 #5805 로, #5974(거부 시 fallback) → 대표 #5813(장애 대응) 으로 close 통합. 본 항목 = blog-autopilot 모델 선택 평가 단일 창구 (Mercury 3 항목 포함 누적 9건). **Action 보강**: 특정 모델 파일럿보다 모델 어댑터 + 평가 셋(비용/품질/거부율) 1회 구축이 재생성 차단에 유효.

## [P4] blog-autopilot 분산 SQLite 도입 가능성 검토 (scout-idea #5087, cycle 1596)

**상태**: 🟡 OPEN — 낮은 우선순위, 탐색 수준.
**What**: "분산 SQLite의 12년" 기사 트리거 — 현재 단일 SQLite(발행 추적 + semantic dedup) 의 SPOF/병목 대비 rqlite 등 분산 솔루션 선제 검토 제안.
**JIT search 확인**: 위 "워커 DB 백업/복구 검증 체계 부재" 항목(cycle 1576)은 복구 리허설 테마 — 본 건(분산/확장성)은 다른 축, 관련 엔트리로만 교차 참조.
**Action**: blog-autopilot 현재 규모(6 niches, 단일 self-hosted runner)에서 SQLite 병목/SPOF 가 실제로 관측된 적 있는지 먼저 확인 — 선제적 아키텍처 변경보다 실측 문제 발생 시 재검토 권장 (현 시점 투기성 높음, P4).

## [P3] 양쪽 워커 CI/CD PATH 틸드(~) 확장 버그 점검 (scout-idea 2건 통합, cycle 1586)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore`/`blog-autopilot` 코드 변경, hub 권한 밖).
**What**: #4464(blog-autopilot self-hosted runner) + #4463(moneyballscore CI/CD) — 같은 원본 기사(따옴표 안 `~` 가 HOME 으로 확장 안 될 수 있음) 트리거로 동시 생성. `export PATH="$PATH:~/.local/bin/"` 같은 패턴이면 `~` 가 literal 문자로 남아 PATH 에 존재하지 않는 디렉토리 추가 = silent 하게 해당 경로 못 찾음.
**Action**: 양쪽 리포 워크플로/스크립트에서 따옴표 안 `~` 사용 패턴 grep (`grep -rn '"\$PATH.*~' .github/ scripts/` 류). 발견 시 `$HOME` 치환 또는 따옴표 밖으로 이동.
**JIT search 확인**: 기존 위키에 self-hosted runner 설정 교훈(playbook-journal-008)은 있으나 PATH 틸드 확장 전용 엔트리 없음 — 신규 영역, 실제 재발 증거는 없는 선제 점검 수준.

## [P3] moneyballscore Bun AOT 컴파일 성능 최적화 검토 (scout-idea #4418, cycle 1586)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore` 코드 변경, hub 권한 밖).
**What**: Bun 의 TypeScript→네이티브 AOT 컴파일 실험 공개 기사 트리거. moneyballscore 성능 병목 지점을 Bun AOT 로 빌드 시 개선 가능성 탐색 제안.
**Action**: 실측 병목 지점(프로파일링) 없이는 우선순위 낮음 — moneyballscore 에 실제 성능 이슈 보고 있을 때 재검토. 현재는 탐색적 기술 소개 수준.

## [P3] blog-autopilot 트렌드 수집 파이프라인 AI 에이전트 차단 방어 (scout-idea #4729, cycle 1589)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: "웹사이트들이 AI 에이전트에 문을 닫고 있음" 기사 트리거 — Google Trends + 4-source AS aggregator 기반 트렌드 수집이 AI 에이전트 차단 로직에 막힐 가능성 선제 경보. 같은 기사로 moneyballscore 쪽은 #4728(위 KBO 스크래퍼 항목에 통합)로 별도 발행.
**Action**: User-Agent 관리, 요청 간격 조절 등 회피/방어 전략 존재 여부 점검. 실제 차단 발생 이력 없으면 우선순위 낮게 — 선제 점검 수준.
**JIT search 확인**: 기존 위키에 AI 에이전트 VM 격리/데이터 유출 방지 엔트리는 있으나 "외부 사이트의 AI 에이전트 차단 대응" 전용 엔트리 없음 — 신규 영역.

## [P3] moneyballscore LLM 기반 분석 엔진 고도화 — 코드 계산 데이터 + 질문형 에이전트 (scout-idea #4730, cycle 1589)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `moneyballscore` 코드 변경 + 제품 방향 결정, hub 권한 밖).
**What**: SIGLENS(코드로 계산한 시장 데이터를 LLM이 해석하는 분석 서비스) 벤치마킹 제안 — KBO 데이터 기반 코드 지표 생성 → LLM 해석 → 예측 고도화, 장기적으로 질문형 AI 에이전트 도입까지 탐색하자는 내용. 버그/보안성 triage 가 아니라 제품 기능 확장 아이디어.
**Action**: moneyballscore 현재 예측 파이프라인에서 "코드 계산 지표 + LLM 해석"을 얼마나 이미 쓰고 있는지 먼저 확인 후, 질문형 에이전트는 별도 feature spec (office-hours 류) 필요 — 탐색 단계, 즉시 구현 대상 아님.
**JIT search 확인**: 기존 위키에 LLM 에이전트 의사결정/구조화 출력 관련 일반 엔트리는 있으나 moneyballscore 분석 엔진 결합 전용 엔트리 없음 — 신규 영역.

## [P3] blog-autopilot self-hosted runner MLX 로컬 추론 성능 최적화 검토 (scout-idea #4722, cycle 1589)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` + home-mbp 머신 설정, hub 권한 밖).
**What**: Apple ML Research MLX/Mac Studio 사례 트리거 — 현재 Xenova multilingual-e5-small 로컬 임베딩을 MLX 로 전환 시 속도 향상 가능성 탐색 제안.
**Action**: 실측 임베딩 생성 병목(프로파일링) 없이는 우선순위 낮음 — 현재 파이프라인 처리 시간이 실제 문제로 보고될 때 재검토. 현재는 탐색적 PoC 수준.
**JIT search 확인**: on-device LLM 추론 최적화 일반 엔트리는 있으나 blog-autopilot 임베딩 파이프라인 결합 사례 없음 — 신규 영역.

## [P3] blog-autopilot semantic dedup 고도화 — Weft 의미 검색 인덱스 도입 검토 (scout-idea #4638, cycle 1589)

**상태**: 🟡 OPEN — 사용자 결정 영역 (worker 리포 `blog-autopilot` 코드 변경, hub 권한 밖).
**What**: 맥OS용 의미론적 검색 인덱스 Weft 소개 기사 트리거 — 현재 Xenova 기반 semantic dedup 로직에 Weft 파일 인덱싱/검색 기능 결합해 중복 감지 정확도/속도 개선 가능성 탐색.
**Action**: 현재 semantic dedup 정확도에 실측 문제(오탐/누락 사례)가 보고된 바 없으면 우선순위 낮음 — 신기술 소개성 제안으로 분류, 실제 dedup 실패 사례 발생 시 재검토.
**JIT search 확인**: JIT 의미 검색/벡터DB 일반 엔트리는 있으나 blog-autopilot dedup 파이프라인 결합 전용 엔트리 없음 — 신규 영역.

## [DONE 2026-07-15] R6 push — BRANCHED stale 해소 (cycle 1454 triage)

**상태**: ✅ DONE — cycle 1454 진단 시 `git rev-list --left-right --count origin/main...main` = `56 0` (pull 전) → `0 0` (pull 후). 완전 동기화.
**해소 경위**: git pull --ff-only origin main 적용. b34922da 언급된 phantom hash (존재하지 않음). 실 MDX fix = 0d78ca73 (이미 origin에 포함). TODOS P0 stale 확정.
**결론**: BRANCHED steady-state — 사용자 batch 머지 시 자연 해소. P0 항목 종료.

## [DONE 2026-07-28 cycle 1464] moneyball deploy drift — 재발 (2026-07-22 cycle 1462, "silent drift family 9/10" 자체 경보)

**상태**: ✅ DONE — cycle 1464 진단 시 moneyball `deploy-drift-alert` 워크플로 07-27 23:20 UTC 이후 연속 success 확인 (자동 해소, 사용자 개입 기록 없음 — Vercel 측 배포 트리거가 뒤늦게 정상 작동한 것으로 추정).
**과거 What**: production `0b4d4b6` vs main HEAD `4042151a` (cycle 1995 lockfile fix), gap 11h. 3회 연속 (18:19 / 20:19 / 22:14 / 23:15 UTC) 실패 경보 — "silent drift family 9/10 재발 의심" 자체 경보.
**결론**: 9/10 재발 스트릭은 10번째에서 자연 해소. 재발 시 새 항목으로 재오픈.

## [P1] dependabot 브랜치 CI 노이즈 — lint-format group (2026-07-28 cycle 1464, #3067/#2842 close)

**What**: moneyball dependabot 브랜치들 (`dependabot/npm_and_yarn/lint-format-*`, `dependabot/github_actions/*` 등) 이 2026-06-11 부터 미머지 누적 (8개+ open PR, gh pr list 확인). 각 브랜치 자체 CI 실패가 매번 hub inbound incident 로 전파 — main 브랜치와 무관한 구조적 노이즈.
**Why**: ws/vite 취약점 항목(위)과 동일 계열이나 별도 그룹(lint-format). #3067, #2842 (cycle 1464) triage 시 발견 — 근본 해결 없이는 계속 재발.
**실측 (2026-12-16, cycle 1741)**: dependabot PR 10건 여전히 open (가장 오래된 것 2026-07-20 #2801). 다만 dependabot 브랜치발 hub inbound 는 2026-09-29 #4273 이 마지막 — 확인한 5건의 CI `check` 는 모두 성공. 허브 쪽 잡음은 멈췄고 남은 건 워커 리포의 미처리 PR 뿐이라 P1 → P3 로 봐도 됨 (제목은 그대로 둠).
**Action (사용자 영역 — moneyball repo)**: dependabot PR 일괄 리뷰 후 머지/close. 8개+ 누적 (types, sentry/nextjs, supabase/ssr, lucide-react, actions/checkout, actions/setup-node, pnpm/action-setup 등).

## [DONE 2026-07-22 cycle 1461] Vercel 인바운드 이슈 abbreviated SHA → incident-auto-close 자동 skip

**What**: Vercel 배포 실패 inbound 이슈가 abbreviated SHA (11자) 를 사용. `incident-auto-close.yml` 은 `grep -oE '[a-f0-9]{40}'` (40자 SHA 필수) 로 추출 → Vercel 이슈는 항상 skip → **영구 수동 트리아지 필요**.
**Why**: cycle 1458에서 #2736/#2741/#2744/#2747 (Jul 17 Vercel) 4건 수동 close 시 발견. 매 Vercel 배포 실패 발생마다 반복 노출.
**Fix (cycle 1461)**: `incident-auto-close.yml:78` `grep -oE '[a-f0-9]{40}'` → `grep -oE '[a-f0-9]{7,40}'` (7~40자 허용). GitHub API 는 abbreviated SHA 수용 — 오탐 시 `gh api` fail gracefully 로 안전 차단.

---

## [P1] moneyball 의존성 감사가 가려진 채 critical 4건 — 구 "ws/vite 취약점" 항목 (2026-06-16 → 2026-12-16 cycle 1741 실측)

**상태**: 🔴 OPEN — 워커 리포 코드 변경 (moneyball 자체 사이클 또는 사용자).
**실측 (2026-12-16, moneyball `origin/main` 5714f433 에서 `pnpm audit` 직접 실행)**: critical 4 / high 27 / moderate 43.
- critical: `@sentry/nextjs` 10.64.0 (패치 10.75.2+), `next` 16.4.0 ×2 (패치 16.4.1+) — 둘 다 `packages/kbo-data` 경로. `cross-spawn` 7.0.6 (eslint 경로, Windows 한정).
- 앱 본체 `apps/moneyball` 은 `next` 16.4.5 로 이미 패치 범위.
- 원래 항목의 `ws` 는 8.21.3 으로 당시 기준(8.21.0)은 넘겼으나 새 권고(8.23.0 미만)에 다시 해당. `vite` 8.0.8 도 해당.
**왜 조용했나**: moneyball `ci.yml` 의 "Dependency audit" 단계가 2026-07-16 부터 `continue-on-error: true` — 실패해도 CI 는 초록이라 허브 inbound 도 0건. "CI 전체 블로킹" 이라던 기존 설명은 7월 이후 사실이 아니었다.
**Action (moneyball)**: `packages/kbo-data` 의 `@sentry/nextjs`·`next` 정리 → overrides 로 전이 의존성 패치 → 감사 단계를 "운영 의존성 critical 만 차단" 으로 교체. 허브가 같은 작업을 한 기록: `docs/solutions/ci-github-actions/2026-12-16-audit-step-or-true-hid-critical-advisories.md`.
**이력**: 허브 batch-close 누적 324건 (2026-07-08 까지). 허브 자체는 cycle 1112 → cycle 1741 에서 다시 정리.

---

## [DONE 2026-05-21] R6 머지 적용 — cycle 943 두 번째 머지 (`5904827`)

**상태**: cycle 943 사용자 옵션 A 두 번째 머지 결정 → INDEX.md conflict 1건 script regen 으로 해소 → merge commit `5904827` 박제. 워커 lesson 23건 흡수 (249→253 entries, +4). embed 재생성 (1827→1938 chunks). BRANCHED 0/261 (origin 0 ahead, local 261 = 본 sess cycle 943 retro 추가 후 262).
**머지 이력**: cycle 913 `9c1589d` (112건 흡수, +6 entries) → cycle 943 `5904827` (23건 흡수, +4 entries). 누적 워커 lesson 흡수 = 135건.
**재발 패턴 확정**: BRANCHED steady-state — 워커 auto-ingest 4-6/일 + 허브 cycle 1-2 commits/cycle = 양방향 발산 구조. 사용자 batch 머지 시점만 0 해소, 직후 즉시 재발.

## [DONE 2026-05-28 cycle 1044] R6 BRANCHED steady-state 구조 인정 — TODOS 항목 종료

**상태**: cycle 977 ~ 1044 동안 추적 미갱신 (67 cycle stale). cycle 1044 mid-review 시 현 BRANCHED = 0/1 (clean except 1 retro commit) 측정. 4번째 user-initiated merge 들 (cycle 1043 본 세션 rebase + push) 로 자연 해소 반복.

**최종 결론**: BRANCHED 재발 = 워커 auto-ingest (4-6/일) + 허브 cycle commits (1-2/cycle) 양방향 발산 구조의 **자연 결과**. PENDING 항목 아님. 사용자 batch 머지/rebase 시점에 자연 해소 → 즉시 재발 → 다음 batch — 4 cycle period 발견.

**누적 머지 이력 (4건)**:
- cycle 913 `9c1589d` (112건 흡수, +6 entries)
- cycle 943 `5904827` (23건 흡수, +4 entries)
- cycle 973 `39d3a30` (worker auto-ingest batch)
- cycle 1043 본 세션 rebase + push (auto-ingest 3건 + cycle 1043/1044 retro 합산)

**누적 워커 lesson 흡수**: 135+건 (cycle 913 + 943 기준, 이후 4-6/일 자연 적층).

**메모리 갱신**: memory `project_bidirectional_compound_growth_goal` 의 "BRANCHED local 11/origin 0" stale 박제 → 정확한 값 "steady-state 4 cycle period, 매 batch 자연 해소" 로 갱신 권장.

**stale 이유 (carry-over #C 분석)**:
- 매 cycle 측정 + TODOS append → cycle-by-cycle 200+ 항목 누적 → 자가 무덤 패턴
- 측정 자체는 evidence 가치 있지만 TODOS 가 보존 layer 부적합 (git log + memory entry 가 정합)
- 룰 갱신: BRANCHED 추적은 weekly mid-review 시 1회 측정만 + memory 갱신

**다음 액션**: 본 항목 DONE 종료. BRANCHED 측정은 mid-review cycle 자연 발화.

## [DONE 2026-05-19] PR #882 Mermaid fix — c3f50bf 에 포함됨
`fix/pr882-mermaid-cylinder-752` 의 Mermaid 수정이 PR #882 squash merge (`c3f50bf`) 안에 포함되어 origin/main 에 머지 완료. 로컬 브랜치 push 불필요. BRANCHED 해소 시 자동 반영.

## [DONE 2026-05-19] R6 대기 — git BRANCHED 재발 (cycle 752 진단) → cycle 753 RESOLVED

**상태**: ✅ DONE — cycle 753 진단 시 git pull fast-forward (750840d, moneyball cycle 651 auto-ingest) → `git rev-list --left-right --count origin/main...main` = `0 0`. 완전 해소.
**해소 path**: origin 1 commit ahead → fast-forward pull. BRANCHED 자동 해소 (사용자 개입 불필요).
**PR #882**: Mermaid fix branch push 는 별도 [PENDING] 항목으로 분리.

## [DONE 2026-05-18] R6 대기 — git BRANCHED 재발 N=203 (cycle 722 진단) → cycle 723 RESOLVED

**상태**: ✅ DONE — cycle 723 진단 시 `git rev-list --left-right --count origin/main...main` = `0 0`. merge commit `53fd280 Merge remote-tracking branch 'origin/main'` 가 diverged 완전 해소.
**총 재발 횟수**: N=203 (cycle 371~722). 마지막 해소 path = 사용자 수동 merge.
**근본 패턴 메모**: matrix push race + moneyball auto-ingest 동시 ingest → 재발 구조 동일. solution `ci-github-actions/2026-05-12-push-race-branched-fix-blocked` 박제. 자동 batch push hook 또는 pull rebase 자동화 = R6 영역 (사용자 결정 시점에 재검토).
재발 evidence: cycle 371~722 (N=203). batch 직후 반복 패턴.

## [DONE 2026-05-13] worker-incident-triage — moneyball inbound 10건 CLOSED + [P1] RESOLVED (cycle 480)

**상태**: ✅ DONE — 10건 CLOSED (cycle 480 worker-incident-triage)
**내역**: CI 실패 8건 + Vercel 실패 2건 (moneyball cycles 354-358 진행 중 발생)
**결론**: [P1] pnpm-lock.yaml RESOLVED — moneyball cycle 358 commit 55ecd62 lockfile sync 완료. 06:21 KST CI success 확인 (CI Failure Dispatch skipped = 정상). 총 누적 23건 전체 CLOSED.

## [DONE 2026-05-13] worker-incident-triage — moneyball inbound incidents 2건 (cycle 473)

**상태**: ✅ DONE — 2건 모두 CLOSED (cycle 473 worker-incident-triage)
**이슈**: #568/#569 — root cause = pnpm-lock.yaml lockfile drift (TODOS [P1])
**결론**: 신규 이슈 아님. [P1] 미해결 상태에서 moneyball CI 계속 실패 중. moneyball fix 필요

## [DONE 2026-05-13] worker-incident-triage — moneyball inbound incidents 3건 (cycle 472)

**상태**: ✅ DONE — 3건 모두 CLOSED (cycle 472 worker-incident-triage)
**이슈**: #564/#565/#567 — root cause = pnpm-lock.yaml lockfile drift (TODOS [P1])
**결론**: 신규 이슈 아님. [P1] 미해결 상태에서 moneyball CI 계속 실패 중. moneyball fix 필요

## [DONE 2026-05-13] worker-incident-triage — moneyball inbound incidents 5건 (cycle 470)

**상태**: ✅ DONE — 5건 모두 CLOSED (cycle 470 worker-incident-triage)
**이슈**: #557/#558/#559/#560/#562 — root cause = pnpm-lock.yaml lockfile drift (TODOS [P1])
**결론**: 신규 이슈 아님. [P1] 미해결 상태에서 moneyball CI 계속 실패 중. moneyball fix 필요

## [DONE 2026-05-14] R6 대기 — git BRANCHED 재발 (cycle 494 진단, local 1 / origin 15)

**상태**: ✅ DONE — cycle 501 curate 시점 0/0 완전 동기 확인. fake batch 87 fake commits revert + 정상 batch 복귀 후 자연 해소. cycle 494 entry stale 박제.
**해소 path**: cycle 495 lesson commit (65aec3f) revert + main 정상 commit 복귀 + watch.sh fresh fire 회복 (한도 회복 대기 중)

## [DONE 2026-05-14] R6 대기 — git BRANCHED 재발 (cycle 493 진단, local 53 / origin 18)

**상태**: ✅ DONE — `git pull` fast-forward 성공. local 0 / origin 0 완전 동기. 실제 diverge는 0/1이었고 pull로 해소.
이전 상태: cycle 493 진단 기준 local 53 / origin 18 (이미 이전 merge로 대부분 해소된 상태였음)

## [DONE 2026-05-13] R6 대기 — git 병합 필요 (BRANCHED 재발 cycle 371)

**상태**: ✅ DONE — commit `23f76f3` (fix: merge origin/main — BRANCHED 해소 local 168 / origin 23 ahead). cycle 464 진단 기준 `0 0` 완전 동기 확인.
이전 상태: local 166개 ahead, origin 22개 ahead (cycle 463 기준)

## [DONE 2026-05-13] moneyball CI fix — pnpm-lock.yaml lockfile drift (cycle 353-358 arc)

**상태**: ✅ DONE — moneyball cycle 358 commit 55ecd62 lockfile sync 완료. moneyball CI 06:21 KST success. CI Failure Dispatch skipped = 정상.
**What**: `apps/moneyball/pnpm-lock.yaml` 재생성 + 커밋
**Why**: cycle 353 knip cleanup에서 `@testing-library/user-event` package.json 제거 후 lockfile 미갱신 → CI `ERR_PNPM_OUTDATED_LOCKFILE` 실패
**누적 이슈**: #552/#553/#555 (cycle 464 close) + #557/#558/#559/#560/#562 (cycle 470 close) + #564/#565/#567 (cycle 472 close) + #568/#569 (cycle 473 close) + cycle 480 10건 — **총 23건** / 전체 CLOSED
**Solution**: `docs/solutions/ci-github-actions/2026-05-13-knip-cleanup-lockfile-drift.md`

## [DONE 2026-05-12] moneyball use-leaderboard.ts lazy init 패치 반영 — 모니터링 완료 (cycle 359)

**상태**: ✅ DONE — cycle 359 진단 기준 moneyball CI 지속 PASS (cycles 323-326 CI PASS 확인).
CI Failure Dispatch = skipped (실패 없음). 해소 조건 충족 (cycle 356 이후 4회+ CI PASS).
**이력**: 7차 (cycle 350) → 8차 (cycle 353, close+fix 동시, commit `44947fd`) → 이후 신규 실패 없음
**Solution**: `docs/solutions/react/2026-05-07-navlinks-setstate-in-useeffect-eslint.md`

## [DONE 2026-05-12] git BRANCHED — local/origin diverge 해소 (cycle 364 확인)

**상태**: ✅ DONE — cycle 364 진단 (`git rev-list --left-right --count origin/main...main` = `0	0`). 완전 동기.
**해소**: merge commit `2808ce6` (2026-05-12 21:31 KST) — moneyball auto-ingest(10:00~10:18) + hub cycles 361-363(18:46~19:00) 양방향 통합 완료
**이전 상태**: cycle 363 진단 시 local 41ahead / origin 33ahead (push race fix 미push 재발)
**Solution**: `docs/solutions/ci-github-actions/2026-05-12-push-race-branched-fix-blocked.md`

## [DONE 2026-05-12] moneyball CI lint 수정 (cycle 307 moneyball 세션 처리 — issue #298 CLOSED)

**What**: `apps/moneyball/src/app/accuracy/page.tsx` 미사용 imports 3줄 삭제
**Why**: ESLint `no-unused-vars` — `Metadata`(line 1), `DayBucket/WeekBucket/RecentForm`(lines 11-13), `SITE_URL`(line 24) 미사용. cycle 296 리팩터(PR #285) 후 잔존. PR #287 머지 후 main CI 차단 (issues #441/#442/#443 → 트리아지 close 5-12) + moneyball cycle 299 picks-polish PR #288 머지 후 재발 (issues #445/#446/#447 → 트리아지 close 5-12) + 추가 13건 (issues #448-#464 → 트리아지 close 5-12 cycle 322) + picks-polish-ui 3건 (issues #466/#467/#468 → 트리아지 close 5-12 cycle 326, transient retry 성공)
**Fix**: 다음 moneyball 세션에서 3줄 삭제 → CI 자동 회복
**Effort**: XS (5분)

- **[DONE 2026-05-12]** BRANCHED 해소 (cycle 333) → `git merge origin/main` + `git push origin main` (INDEX.md 141개 유지, 173 commits 배포, 0/0 동기화)

## [DONE 2026-05-12] auto-ingest.yml push race retry 강화 (cycle 29 fix-incident carry-over, R6 사용자 영역)

**What**: `.github/workflows/auto-ingest.yml` 의 self-policy/incident/lesson 분기에서 `push_main_with_retry` 함수 fail 시 issue close 단계 도달 보장
**Why**: cycle 29 진단 — issue #179 (5-4 14:01:08Z) 가 OPEN 으로 stuck. run #25323381271 이 self-policy 분기에서 첫 `git push origin main` fail (race: run #25323359857 이 0.5s 먼저 push 성공) 직후 step exit 1 — `set -euo pipefail` + bash `bash -e` 영향으로 함수 retry 진입 전 caller 종료. 결과: raw 파일 push 실패 + issue close 단계 도달 못 함 → audit trail 결손
**Fix 영역**: workflow yaml = R6 사용자 영역 (메모리 `feedback_claude_code_action_workflows_write_block`). 자율 PR X
**Sub-deps**:
- 함수 호출 site (line 277/372/416) `|| PUSH_FAILED=1` 가드 추가
- issue close 단계 (line 422-426) 를 push 결과와 분리, push 실패 시 close body 에 ⚠ 명시
- push 함수 내부 `set +e` 격리 (함수 진입 시 명시적 비활성)
**완료 신호**: 다음 동시 dispatch 자연 재현 시 push fail 발생해도 issue close 도달 + raw 파일 backfill log
**자율 처리 한계**: cycle 29 partial — raw 파일 backfill (#179) + close 만 자율, code fix 사용자 PR 후속
**Reference**: cycle 29 cycle_state + run #25323381271 fail log

## [DONE 2026-05-12] 워커 trends.ts pickQueue test fix — PR #87 생성 (blog-autopilot)

**What**: `src/lib/trends.ts:361` `JSON.parse(raw)` undefined guard + `src/lib/__tests__/trends.test.ts` pickQueue 2 test 5000ms timeout 원인 fix
**Why**: cycle 26 진단 — issue #171 (main CI fail 9baae1a) root cause 가 본 fix. SKILL.md 머지가 노출 trigger 일 뿐, pre-existing main CI broken 상태. 워커 local 339 test vs main 358 test = local stale 상태 (PR #66 self-verify 시 main pull 안 함)
**Fix 영역**: 워커 (blog-autopilot), 다음 워커 세션
**Sub-deps**:
- trends.ts:361 — JSON.parse(raw) raw undefined → SyntaxError. guard 추가 또는 LLM mock 시 raw 보장
- trends.test.ts pickQueue 2 test — "count defaults to 5" / "count override: opts.count=3" timeout 5000ms. 원인 분석 (LLM mock 의존?)
**완료 신호**: 워커 PR fix 머지 → main CI 재실행 PASS → issue #171 같은 inbound 자연 회피
**Reference**: cycle 26 cycle_state JSON + lesson commit (5-4)

## [DONE 2026-05-12] drift detection 자동화 — sessionstart hook 포함 완전 처리

**Partial shipped**: cycle 74 closed-loop-design SUCCESS (2026-05-06, commit `5aaca40`) — develop-cycle-hub SKILL.md 진단 단계 첫 step 에 `git fetch origin --quiet` + `git rev-list --left-right --count origin/main...main` diverged 감지 line 박제. cycle 75 dogfood PASS.
**What** (잔여): sessionstart hook (settings.json) 영역 — 매 새 세션 시작 시 git fetch 자동 수행
**Why**: 일반 세션 시작 시 git pull 실패 silent surface → sessionstart hook 갱신 필요 (R6 사용자 결정 영역)
**Trigger**: cycle 11 lesson + cycle 74 N=2 재발 → SKILL.md 부분 처리. **N=3 재발 시** settings.json 갱신 사용자 결정
**Effort**: S — settings.json `SessionStart` hook 1줄 추가

## [DONE 2026-05-12] GH Actions Node.js 20 → 24 마이그레이션

**What**: `.github/workflows/` 전체 — `actions/checkout@v4`, `actions/setup-node@v4` 등 Node.js 20 기반 actions 를 Node.js 24 지원 버전으로 업그레이드
**Why**: cycle 310 worker-lesson CI 경고 — "Node.js 20 actions are deprecated. forced to Node.js 24 starting June 2nd, 2026". 현재: deprecated warning. 2026-06-02 이후: 강제 실행 + 예상치 못한 동작 가능
**Fix 영역**: workflow yaml = R6 사용자 영역 (20개+ 워크플로 일괄 업데이트)
**Recommended fix**: `actions/checkout@v4` → `actions/checkout@v5` (Node.js 24 지원), `actions/setup-node@v4` → `actions/setup-node@v5` (또는 `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24=true` env 추가로 임시 opt-in)
**Effort**: S — sed 일괄 치환 가능
**Deadline**: 2026-06-02 (3주 남음)

## [DONE 2026-05-12] weekly-triage.yml — CI 알림 스텁 필터링

**What**: `payload_type: incident` 유형 raw-source 파일을 weekly-triage issue 에서 제외 (또는 별도 섹션으로 분리)
**Why**: cycle 297 Issue #419 분석 — 33건 전부 CI 실패 알림 스텁 (commit hash + run URL 만, 학습 내용 없음). `/ingest` 대상이 아님. 매주 triage issue 에 포함되어 불필요한 manual review 비용 발생
**Fix 영역**: `.github/workflows/weekly-triage.yml` = R6 사용자 영역 (yaml 수정)
**Recommended fix**: frontmatter `payload_type: incident` 파일은 triage 체크리스트 제외 → 자동 archive (`_archive/` 이동) 또는 별도 🔕 섹션
**Effort**: S — weekly-triage.yml raw-sources 스캔 로직 1 조건 추가

## [DONE 2026-05-12] raw-sources auto-archive 자동화

**What**: auto-ingest 후 처리 완료된 raw-sources/*.md 를 자동으로 `_archive/` 로 이동
**Why**: cycle 7 — raw-sources 누적 누적, archive 율 저조. entry 변환 후 raw 파일 archive 단계 부재
**Trigger**: N≥3 재발 또는 raw-sources/ 50건 초과 시
**Effort**: M — auto-ingest workflow 끝 step 에 archive 분기 추가

## [DONE 2026-05-12] auto-ingest connections 자동 결손 root cause

**What**: journals isolated (connections [] 박제) — auto-ingest workflow 가 entry 생성 시 connections cross-update 단계 누락
**Why**: `/ingest` 명령은 connections 5~15 + 양방향 cross-update 정합. auto-ingest workflow LLM 자동 호출 흐름은 이 단계 누락
**Trigger**: N≥3 재발 시 closed-loop-design chain trigger
**Effort**: M~L — auto-ingest.yml 분석 + LLM prompt + cross-update 통합

## [P3] embed-on-push incremental embedding

**What**: 변경된 entry 만 embed, 기존 embeddings.json 재사용
**Why**: 현재 매 push 마다 전체 재생성. entry 500개 초과 시 빌드 타임아웃 리스크
**Trigger**: 6개월 경과 또는 entry 500개 초과
**Effort**: M — embed-content.mjs sha hash 기반 cache 전환

## [P2] Phase 4c — Gemini 진단 + workflow test infra (deferred)

**What**: E2 Gemini 진단 layer + workflow test infra (Bats/GH actions harness) + E4 + D7
**Trigger**: 4b vector 안정화 후 / N≥3 lesson 재발 패턴 누적 후
**Effort**: E2 ~30분, workflow test infra ~1h, E4 XL ~3h

## [P3 → 흡수] Phase 4b — E2 measurement + E3 CLI

Phase 5 ship 으로 비전 완성 — 4b 측정 게이트 의미 상실. E2/E3 는 운영 데이터 누적 후 자연 진행 또는 deferred.

---

## DONE History (compressed)

- **[DONE 2026-05-13]** cycle 475 skill-evolution SE #116 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 자기조정 불가 마커 유지 cycle 476, N=380 batch 394-773, zero-touch 64+→474+)
- **[DONE 2026-05-12]** cycle 372 skill-evolution SE #77 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 자기조정 불가 마커 유지 cycle 373, N=30 batch 364-393, zero-touch 64+→371+)
- **[DONE 2026-05-12]** cycle 367 skill-evolution SE #76 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% → retro 348-367 40% 마커 skip 자기조정 성공, N=30 batch 364-393, zero-touch 64+→366+)
- **[DONE 2026-05-12]** cycle 366 skill-evolution SE #75 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 자기조정 불가 마커 유지 cycle 367, N=30 batch 364-393, zero-touch 64+→365+)
- **[DONE 2026-05-12]** cycle 365 skill-evolution SE #74 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 자기조정 불가 마커 유지 cycle 366, N=30 batch 364-393, zero-touch 64+→364+)
- **[DONE 2026-05-12]** cycle 345 skill-evolution SE #67 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 마커 유지 cycle 346, N=28 batch 336-363, zero-touch 64+→344+)
- **[DONE 2026-05-12]** cycle 344 skill-evolution SE #66 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 마커 유지 cycle 345, N=28 batch 336-363, zero-touch 64+→343+)
- **[DONE 2026-05-12]** cycle 339 skill-evolution SE #65 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속 후 retro 320-339 40% 마커 skip, N=28 batch 336-363, zero-touch 64+→338+)
- **[DONE 2026-05-12]** cycle 337 skill-evolution SE #64 — stage 3 evidence 갱신 (명단 동일 7개, SE 35% 연속, 마커 유지 cycle 338, N=28 batch 336-363, zero-touch 64+→336+)
- **[DONE 2026-05-12]** cycle 336 skill-evolution SE #63 — stage 3 evidence 갱신 (명단 변화 8→7: fix-incident 탈퇴 activation, N=28 batch 시작 336-363, zero-touch 63+→335+)
- **[DONE 2026-05-12]** cycle 335 worker-incident-triage — moneyball CI stubs 9건 batch close (#477/#479/#480/#481/#482/#484/#485/#487/#488) — develop-cycle 311-314 PR 머지 완료 확인 + transient main CI 해소 확인
- **[DONE 2026-05-08]** moneyball MockResult<T> + PitcherFipTrend.tsx:40 TypeCheck fix → commit `1775b56` (cycle 272 fix-incident), CI 연속 PASS 확인 (cycle 289 worker-incident-triage)
- **[DONE 2026-05-08]** BRANCHED N=22 해소 (cycle 257) → `git merge origin/main` (merge 65fbd78, INDEX.md 123개 정정)
- **[DONE 2026-05-07]** BRANCHED 해소 (cycle 221→222) → `git merge + push origin main` (bd821ec)
- **[DONE 2026-05-07]** GH Actions billing 전체 차단 해소 → 퍼블릭 레포 전환 + 결제 처리 (run #25471190398)
- **[DONE 2026-05-07]** moneyball NavLinks.tsx lint fix → PR #212 (cycle 229, PASS_ship 100)
- **[DONE 2026-05-04]** develop-cycle-blog skill fork → blog-autopilot PR #66 (9baae1a, chain pool 10)
- **[DONE 2026-05-06]** eslint config `_` prefix → already 박제 (cycle 52 발견, pnpm lint exit 0)
- **[DONE 2026-05-06]** 외부 scheduler 이관 → Cloudflare worker T9 PR #51 완료 (T7 폐기)
- **[DONE 2026-05-06]** develop-cycle-hub N=20 milestone → Phase 2 진입, trigger 5 첫 충족 (0회 chain: polish-ui/dimension-cycle/design-system)
- **[DONE 2026-05-04]** develop-cycle-hub N=10 dogfood → chain 7/11 발화, ship PR #133~153
- **[DONE 2026-05-04]** develop-cycle-hub N=3 첫 dogfood → PR #133 (curate) / #134 (review-code)
- **[DONE 2026-04-30]** Phase 5 — 양방향 무한성장 자동화 완성 (비전 1+2+3 검증, moneyball PR #16+19)
- **[DONE 2026-04-29]** Phase 4a — D4+D5+D4 dual ship (playbook PR #61+62, moneyball PR #14+16)
- **[DONE 2026-04-29]** Phase 4-pre — inventory+schema 정정 (PR #60, Actions×8→14 정정)
- **[DONE 2026-04-28]** T5 Fine-grained PAT 전환 → GH_PAT 만료 2027-04-27, T5.1 PLAYBOOK_PAT 추적 미완
- **[DONE 2026-04-28]** T9 GH Actions cron → Cloudflare Workers 이관 (PR #51, wrangler.toml 8 workflow dispatch)
- **[DONE 2026-04-27]** T8 Pull 축 ✅ (blog-autopilot lesson → auto-ingest PR #42 → squash 11251f2) / Push 축 ⏸ billing 해소 후 재검증
- **[DONE 2026-04-27]** T6 운영 noise 재평가 → 4 채널 정상 운영 확인
- **[DONE 2026-04-23]** Pull (b) Level 3 에러 → Journal 자동화 채널 GA (auto-ingest e2e 검증)
- **[DONE 2026-04-22]** T5 품질 검증 → PR #27 (자기 점검 제거 + query-router 14 키워드 + agents 2 entries)

<!-- BRANCHED [P0] R6 대기 갱신: cycle 966 -->
