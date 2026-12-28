# [ci-github-actions] Compiled Truth

코드 게이트 승격: ✅ 완료 — `.claude/commands/ci-github-actions-guard.md` (2026-05-07, cycle 141)

## 종합 (23건, 최종 갱신 2026-12-29)

- **재발 횟수**: 28건+ (notify-workers 계열 4건 + billing-block 3 레포 + MockResult<T> type 재발 6건 + PR branch old-base audit 1건 + push race BRANCHED block 5건 + compareModels-shadow test sync gap 1건 + knip cleanup lockfile drift 1건 + worker unconditional inject test mismatch 5건 + issue body control chars jq parse 2건 + heredoc column-0 회귀 20+ 연속 + moneyball combo-check timeout 2건 + unpushed fix 재발 4건+)
- **현재 최선 해결책**: `docs/solutions/ci-github-actions/` 개별 solution 참조
- **코드 게이트 승격**: ✅ 완료 — `.claude/commands/ci-github-actions-guard.md` (2026-05-07)
- **마지막 발생**: 2026-12-28 (요청·단계·job 상한 부재 4층 연속 — cycle 1975~1978, #23)
- **승격 후 재발 추적 (2026-12-14, cycle 1680)**: 승격(2026-05-07) 이후 #11~#13 이 이 문서에 반영 안 된 채 쌓여 있었음 — 승격 스캔은 "승격 완료" 카테고리를 다시 안 보기 때문. `scripts/lib/solution-scan.mjs` 의 compiled-truth 미반영 검사가 `pnpm run lint:wiki` (Compiled Truth Drift) 와 `scan-promotions` 에 노출.

### 주요 교훈 요약

| # | 문제 | 핵심 해결 | 반복? |
|---|------|-----------|-------|
| 1 | heredoc EOF yaml indent 충돌 — bash heredoc 종료 토큰 미인식 | heredoc 폐기 → multi-line string 대체 | 3회 재발 |
| 2 | guard skip cascade 갭 — 후속 step 이 guard output 체크 누락 | 모든 후속 step if 조건에 guard chain 명시 | 2회 재발 |
| 3 | Billing block — LLM 에이전트 자동화로 Private repo 2,000 min/월 소진 | Public 전환 (즉시) 또는 spending limit 상향 | 1회 (3 레포 동시) |
| 4 | moneyball silent-drift.test.ts MockResult<T> type — discriminated union 강화로 `{ value }` 형식 무효화 | `type: 'return'` 필드 추가. 워커 PR fix 필요 (R6 외부 레포) | 6회 재발 (2026-05-08 단일 세션 4건) |
| 5 | PR branch old-base audit failure — BRANCHED 상태에서 security patch 미push, PR branch 가 구버전 가져감 | local main 즉시 push (R6). 장기: security patch 후 즉시 batch push 권장 | 1회 (PR #418/#421, 2026-05-12) |
| 6 | push_main_with_retry 레이스 — BRANCHED로 수정 origin 미배포 → 재발 루프 | origin 즉시 push (R6). CI-critical workflow 수정 시 batch push 즉시 실행 | 5회 (cycle 29→47→354→357→359) |
| 7 | compareModels-shadow test sync gap — 리팩터 상수 rename 후 테스트 기댓값 미동기 (string literal mismatch) | 리팩터 커밋 시 테스트 파일 동시 grep 후 동기화. workaround: TypeScript 타입이 잡지 못하는 경우 수동 확인 필수 | 1회 (hub issue #548, moneyball cycle 349 fix, 2026-05-13) |
| 8 | knip cleanup 후 pnpm-lock.yaml 미갱신 — dependency 제거 후 lockfile stale → `ERR_PNPM_OUTDATED_LOCKFILE` | knip 실행 후 반드시 `pnpm install` + lockfile diff 확인 + 함께 커밋. LLM이 typecheck/test 통과해도 lockfile 별도 확인 의무 | 1회 (hub issues #552/#553/#555, moneyball cycle 353, 2026-05-13) |
| 9 | 워커 신규 inject 기능 무조건부 활성 → 기존 `undefined` 기대 테스트 assertion fail | 신규 inject 추가 시 관련 테스트 toBeUndefined 케이스 동시 grep + 조건부 주입 또는 테스트 갱신. 워커 자체 fix 필요 (R6) | 5회 재발 (blog-autopilot hub issues #1045/#1046/#1049/#1053/#1056, cycles 952/953/955/962/967, 2026-05-21) |
| 10 | GH issue body 제어문자 U+0000-U+001F → jq parse error + pipe subshell counter 격리 | Python strict=False + regex strip (pre-jq). `while ... done < <(jq ...)` process substitution. `|| { skip; continue }` close error handling | 2회 crash (hub incident-auto-close run#18/#19, hub issue #2124, cycle 1230, 2026-06-29) |
| 11 | incident-auto-close.yml heredoc 종료 토큰 column 0 → YAML 파싱 실패, 0초 "workflow file issue" 20+ 연속 | `python3 -c` 단일 라인 전환. **게이트**: `scripts/__tests__/workflow-yaml-parse.test.mjs` 가 모든 워크플로를 js-yaml 로 파싱 (column-0 회귀 재현 포함) — 수동 커맨드만 있던 #1 계열의 첫 자동 게이트 | #1 계열 4회째 (2026-07-06) |
| 12 | moneyball `combo-check-data.test.ts` 5000ms timeout — CI 러너 경합 시 단일 테스트만 간헐 초과 | 해당 테스트 timeout 상향 또는 로딩 최적화 (moneyball 워커 영역, R6 외부 레포) | 2회 (hub #4732/#4880, 2026-10-19~20) |
| 13 | 로컬 전용 fix 가 unpush → origin 기반으로 매일 새로 만드는 브랜치마다 같은 버그 재발 | fix 판정 기준을 `git merge-base --is-ancestor <sha> origin/main` 로. 회전 끝 `batch-push.sh` 자동 push (2026-12-10) + stale auto-ingest PR 경보 | 4회+ (PR #5589~#5693, cycle 1603→1609) — 메타 #4 의 3번째 사례 |
| 14 | Push 정책 전환(PR 없이 main 직접 커밋) 후 PR 이벤트 전용 워크플로가 0회 실행으로 정지 + 얕은 checkout(`fetch-depth: 5`)이 큰 batch push 의 before SHA 를 못 찾아 `|| true` 로 빈 diff → "변경 없음" success | 태깅을 push 트리거 워크플로에 흡수 + full checkout. **게이트**: `workflow-yaml-parse.test.mjs` "PR 전용 트리거" 테스트 — 자동 트리거가 `pull_request*` 뿐인 워크플로 실패 (첫 실행에서 `auto-cross-update-shadow.yml` 검출 → 폐기) | 3회 (cycle 1692 대시보드 지표 / 1693 auto-workers-tag / 1694 notify-workers, 2026-12-14) |
| 15 | notify-workers 워커별 루프가 라벨 생성 오류를 삼켜 한 워커만 사유 없이 "label not found" | 워커별 실패 격리 + `only_worker` 재전달 입력 + 단계 실행 테스트 | 같은 워크플로 오류 삼킴 2회째 (cycle 1705) |
| 16 | `pnpm audit ... \|\| true` 가 운영 의존성 critical 권고를 5개월 가림 | 운영 의존성 critical 만 막는 CI 단계. 워크플로 전체 `\|\| true` 36곳은 하나씩 확인 (아래 게이트 판단) | 오류 삼킴 3회째 (cycle 1741) |
| 17 | auto-connections 가 auto-ingest 에서 결함 3개가 겹쳐 한 번도 동작 안 했는데 exit 0 | 할 일을 못 하면 exit 1 + 워크플로와 같은 입력으로 통째로 실행하는 테스트 | "success 인데 실물은 빔" 계열 (cycle 1754) |
| 18 | 월 1회 워크플로가 두 달 연속 실패했는데 감시 목록(2개)에 없어 45일간 모름. 직접 원인은 이슈 본문 65,536자 초과 — 새로 만들 때만 걸리고 기존 이슈 수정은 통과해서, 이슈를 닫은 다음 달부터 실패 | 본문에 싣는 행 수 제한. **게이트**: `find-failing-workflows.mjs` 가 매일 활성 워크플로 전부에서 첫 실패 후 24시간 넘게 성공이 없는 것을 이슈로 알림 | 2회 (2026-11-01·12-01, [상세](2026-12-17-monthly-workflow-failed-unnoticed-issue-body-limit.md), cycle 1755) |
| 19 | 봇 PR 재발화 chain(`ai-review-chain`)에 멈춤 조건이 없어, Test Gate 실패한 Journal PR 에 auto-ingest 가 끝날 때마다 같은 내용의 빈 커밋 + 실패 코멘트가 쌓임 (#5485: 커밋 100·코멘트 377). chain 은 매번 success | 대상 PR HEAD 가 이미 재발화 커밋이면 skip (입력이 바뀔 때만 재시도). 막힌 PR 은 stale PR 경보가 알림. 게이트: `ai-review-chain-step.test.mjs` | 4회 (PR #5456/#5461/#5485/#5951, 2026-11-02~12-10, cycle 1805) — `2026-12-20-ai-review-chain-refired-failing-bot-pr` |
| 20 | 봇(`ai-review.yml`, GITHUB_TOKEN)이 squash 병합한 Daily Ingest 글 17건이 notify-workers push 트리거를 못 깨워 태깅·알림에서 통째로 빠짐. 다음 사람 push 의 before 는 이미 병합 뒤라 범위 밖 | 병합 step 이 SHA 를 출력하고 바로 뒤에서 `gh workflow run notify-workers.yml -f base_sha=<sha>~1` (dispatch 는 GITHUB_TOKEN 으로도 실행됨). 게이트: `notify-workers-trigger.test.mjs` | GITHUB_TOKEN 재귀 방지 3회째 (Vercel 배포 · ai-review · notify-workers), cycle 1826 — `2026-12-21-bot-merge-skips-notify-workers` |
| 21 | `workers.config.json` 의 `registered`(알림 대상)와 `workers` 맵(저장소)이 어긋나면 notify-workers 는 warning 후 skip 으로 success, PAT 안내는 그 저장소를 조용히 뺌. 검사 없음 (잠복) | repo 못 찾은 워커를 실패로 모아 self-report, PAT 안내 맨 앞에 경고. 게이트: `pat-required-access.test.mjs` 등록부 대조 (두 목록 키 일치) | 등록부 복제 목록 누락 계열 4회째 (12-14 하드코딩 표 · 1876 scout · 1877 관제탑), cycle 1880 — `2026-12-24-worker-registry-two-lists-silent-skip` |
| 22 | 로컬 `gh` 2.67 이 새 run 로그 압축 형식(잡당 파일 1개)을 못 읽어 `gh run view --log`/`--log-failed` 가 오류 없이 0 바이트. self-report 이슈가 안내하는 명령 그대로라 "로그 없음" 으로 보임 | `brew upgrade gh` (2.108 은 정상). 못 올리면 잡 로그 API (`actions/jobs/<id>/logs`). 자동 게이트 없음 — 소비자가 사람·사이클 세션뿐 (러너 gh 는 최신) | 3회 (cycle 1795·1944 우회만, 1947 원인 확인) — `2026-12-27-gh-run-view-log-empty-old-gh` |
| 23 | 외부 호출·단계·job 에 상한이 없어 무응답 하나가 바깥 제한을 통째로 먹음 — SDK 요청(키당 약 29분), curl(360분), continue-on-error 단계(뒤 PR·알림 단계 잘림), job 12개(360분, auto-ingest 대기열까지 6시간). job 제한 초과 = 취소라 `failure()` 알림도 안 돎 | 층마다 안쪽 상한 + 상한 초과를 실패 경로로 처리(`\|\| true` + `000`). 게이트 4개: `job-timeout` · `continue-on-error-timeout` · `gemini-key-workflows` · `gemini-client` 테스트 | 4회 연속 (cycle 1975→1976→1977→1978, 전부 실물 대조로 발견) — `2026-12-29-missing-upper-bound-request-step-job` |

### 메타 패턴

1. **yaml + bash 이중 환경 충돌**: yaml 은 indent 기반 파싱, bash heredoc 는 column-1 토큰 인식. 두 파서가 공존하는 yaml `run:` 블록에서 표면 에러가 실제 원인을 숨기는 패턴 반복.

2. **Guard skip cascade 갭**: 다단계 conditional step chain 에서 "마지막 step 만 if 체크" 패턴. step A skip → step B skip → step C 는 A 결과 없이 실행. notify-workers 계열에서 4건 동일 구조.

3. **LLM 에이전트 자동화 환경 인프라 한도**: 일반 개발 팀 대비 PR/CI 회전 속도 10~50x. Free tier 한도 (GH Actions 2,000 min/월, Vercel 100회/일) 1~2주 소진. **Private repo + LLM 자동화 = 조합 위험.**

4. **BRANCHED 차단 재발 루프**: CI-critical 수정이 local commit으로만 존재하고 BRANCHED 상태에서 push 지연 시 — origin은 구버전 실행 → 동일 버그 재발 무한루프. solution #5(security patch)와 #6(push race) 모두 동일 구조. **CI-critical workflow 수정 = 즉시 batch push 트리거.** #13 이 같은 구조의 3번째 사례 — 2026-12-10 부터 회전 끝 자동 batch push 로 구조적 완화.

5. **외부 API JSON 신뢰 금지**: GitHub API (`gh issue list --json`) 등 외부 source JSON 은 spec 위반 (제어문자 미escape) 가능. `jq` 직접 파싱 전 sanitization 레이어 필수. Python `json.loads(strict=False)` + regex strip 이 실용적 패턴.

6. **운영 정책 전환이 의존 장치를 조용히 고사시킴**: 정책(Push 정책 2026-05-12)이 바뀌면 그 정책의 산출물(PR 이벤트, 작은 push 단위)을 전제로 한 워크플로·지표가 실패가 아니라 *0회 실행* 또는 *빈 결과 success* 로 멈춘다 — run 이 없으니 경보도 없다. 정책 전환 시 `grep -l pull_request .github/workflows/` + `fetch-depth` + `|| true` 점검. #14 이후 PR 전용 트리거는 vitest 게이트가 자동 차단.

7. **기본 상한이 "무한" 이면 바깥 제한이 실제 상한이 되고, 바깥 제한은 알림을 지운다**: curl·job(360분)·Node fetch(300s)·SDK 재시도는 안쪽에 상한을 안 두면 무응답 하나로 단계·job 제한까지 간다. job 제한 초과는 취소라 `failure()` 알림이 안 돌고, 단계 제한 초과는 뒤 단계를 자른다 — "느림" 이 아니라 조용한 누락. 상한을 넣을 땐 상한 초과가 만드는 새 실패 경로(`bash -e`)도 같이 처리. #23 이 네 층(SDK·curl·단계·job)에서 연속 발견, 전부 실패 신호 없이 실물 대조로만 나왔다.

## 개별 솔루션 목록

1. [2026-05-01 — notify-workers heredoc EOF gap](2026-05-01-notify-workers-heredoc-eof-gap.md) — heredoc 3회 재발
2. [2026-05-02 — notify-workers guard skip cascade](2026-05-02-notify-workers-guard-skip-cascade-gap.md) — guard chain 2회 재발
3. [2026-05-07 — billing block all workflows](2026-05-07-billing-block-all-workflows-blocked.md) — 3 레포 동시 차단
4. [2026-05-08 — moneyball silent-drift MockResult<T> type](2026-05-08-moneyball-silent-drift-mockresult-type.md) — 6건 재발 (cycle 266/268)
5. [2026-05-12 — PR branch old-base audit failure](2026-05-12-pr-branch-old-base-audit-failure.md) — BRANCHED + security patch 미push 조합 (cycle 303)
6. [2026-05-12 — push race BRANCHED fix blocked](2026-05-12-push-race-branched-fix-blocked.md) — push_main_with_retry 레이스 5회 재발, BRANCHED 차단 구조 (cycle 359)
7. [2026-05-13 — compareModels-shadow test sync gap](2026-05-13-refactor-const-rename-test-sync-gap.md) — 리팩터 상수 rename → 테스트 기댓값 미동기 (cycle 447, hub issue #548)
8. [2026-05-13 — knip cleanup lockfile drift](2026-05-13-knip-cleanup-lockfile-drift.md) — knip 후 pnpm-lock.yaml 미갱신 → ERR_PNPM_OUTDATED_LOCKFILE (cycle 353, hub issues #552/#553/#555)
9. [2026-05-21 — worker unconditional inject test mismatch](2026-05-21-worker-unconditional-inject-test-mismatch.md) — blog-autopilot adsense/molit author box 무조건부 주입 + 방치 → editor.test.ts 5건 fail (hub issues #1045/#1046/#1049/#1053/#1056, cycles 952/953/955/962/967)
10. [2026-06-29 — issue body control chars jq subshell](2026-06-29-issue-body-control-chars-jq-subshell.md) — GH issue body U+0000-U+001F + pipe subshell counter isolation + close set-e crash (hub issue #2124, cycles 1230/1231)
11. [2026-07-06 — incident-auto-close heredoc column-0 regression](2026-07-06-incident-auto-close-heredoc-column0-regression.md) — #1 계열 4회째. workflow YAML 파싱 테스트로 자동 게이트화 (cycle 1680)
12. [2026-10-21 — moneyball lotto combo-check test timeout](2026-10-21-moneyball-lotto-combo-check-test-timeout.md) — 단일 테스트 간헐 timeout 2회 (moneyball 워커 영역)
13. [2026-11-09 — unpushed fix recurs on origin-based branches](2026-11-09-unpushed-fix-recurs-on-origin-based-branches.md) — 로컬 fix 미push → 매일 재발 + auto-ingest PR 41건 적체
14. [2026-12-14 — push policy dependent workflow silent death](2026-12-14-push-policy-dependent-workflow-silent-death.md) — PR 트리거 소멸 + 얕은 checkout, 워커 push 채널 6개월 정지 (cycle 1694). PR 전용 트리거 게이트화 (cycle 1696)
15. [2026-12-15 — notify-workers label create error swallowed](2026-12-15-notify-workers-label-create-error-swallowed.md) — 같은 워크플로 오류 삼킴 2회째. 워커별 실패 격리 + `only_worker` 재전달 + 단계 실행 테스트 (cycle 1705)
16. [2026-12-16 — audit step `|| true` hid critical advisories](2026-12-16-audit-step-or-true-hid-critical-advisories.md) — "오류 삼킴으로 신호 소실" 3회째 (#14·#15 에 이어). 일시 장애용 `|| true` 가 되돌릴 조건 없이 5개월 남아 운영 의존성 critical 5건을 가림. 운영 의존성 critical 만 막는 CI 단계 추가 (cycle 1741)
17. [2026-12-17 — auto-connections never ran (exit 0)](2026-12-17-auto-connections-never-ran-exit-0.md) — 결함 3개가 겹쳐 자동 연결이 한 번도 동작하지 않았는데 success 로 표시. 실패를 exit 1 로 바꾸고 워크플로와 같은 입력으로 통째로 실행하는 테스트 추가 (cycle 1754)
18. [2026-12-17 — monthly workflow failed unnoticed, issue body limit](2026-12-17-monthly-workflow-failed-unnoticed-issue-body-limit.md) — 월 1회 작업 실패를 45일간 모름. 게이트: `find-failing-workflows.mjs` (cycle 1755)
19. [2026-12-20 — ai-review-chain refired failing bot PR](2026-12-20-ai-review-chain-refired-failing-bot-pr.md) — 멈춤 조건 없는 재발화 chain 이 막힌 봇 PR 에 커밋 100·코멘트 377 (cycle 1805)
20. [2026-12-21 — bot merge skips notify-workers](2026-12-21-bot-merge-skips-notify-workers.md) — GITHUB_TOKEN 병합이 push 트리거를 못 깨워 Daily Ingest 글 17건 태깅·알림 누락 (cycle 1826)
21. [2026-12-24 — worker registry two lists silent skip](2026-12-24-worker-registry-two-lists-silent-skip.md) — 등록부 두 목록 불일치로 워커가 경고만 남기고 빠짐. 등록부 대조 게이트 (cycle 1880)
22. [2026-12-27 — gh run view log empty (old gh)](2026-12-27-gh-run-view-log-empty-old-gh.md) — 로컬 gh 2.67 이 새 로그 압축 형식을 못 읽어 빈 출력 (cycle 1947)
23. [2026-12-29 — missing upper bound (request/step/job)](2026-12-29-missing-upper-bound-request-step-job.md) — 상한 부재 4층 연속, 게이트 4개 (cycle 1975~1978, 기록 1979)

## 승격 후보 분석

임계 충족 (3건). 승격 방향:

- **자동 탐지 hook** (`no-heredoc-in-yaml.sh`): yaml `run:` 블록 heredoc 패턴 pre-commit 차단
- **guard chain validator** (`scripts/lib/validate-workflow-guards.mjs`): step 간 if 조건 chain 검증
- **billing monitor script** (`scripts/lib/check-gh-billing.sh`): 월간 GH Actions 분 소진률 체크

우선순위: billing monitor (재발 비용 가장 큼) > guard chain validator (notify-workers 계열 반복) > heredoc hook (이미 행동 패턴 교정됨).

> 2026-12-14 승격 상태 정리 (cycle 1693) — 위 3개 중 2개는 7개월간 파일이 존재하지 않았다:
> - **guard chain validator** → ✅ 구현. 별도 스크립트 대신 `scripts/__tests__/workflow-yaml-parse.test.mjs` 의 "workflow guard skip cascade" 테스트로 (모든 워크플로 자동 검사). 첫 실행에서 `auto-workers-tag.yml` 에 notify-workers 와 같은 갭 4곳이 그대로 남아 있던 것을 잡아 수정 — 이 워크플로는 Push 정책(PR 없음) 이후 2026-05-12 부터 트리거되지 않아 잠복 상태였다.
> - **billing monitor** → ❌ 폐기. 원인(Private repo 2,000분/월 한도)이 playbook·moneyballscore·blog-autopilot 3개 레포 모두 PUBLIC 전환으로 구조적으로 사라짐 (2026-12-14 `gh repo view` 실측). 레포를 다시 Private 로 돌리면 재검토.
> - **heredoc hook** → ✅ 아래 정정대로 vitest 로 대체.
>
> 2026-12-14 정정: "heredoc 은 행동 패턴 교정됨" 판단은 틀렸다 — 2026-07-06 에 4회째 재발 (#11). 규칙 문서로는 못 막아 YAML 파싱 테스트로 자동화 (hook 대신 vitest — `batch-push.sh` 가 push 전에 vitest 를 돌리므로 같은 효과).
>
> 2026-12-16 게이트 판단 (cycle 1744) — #16 은 기존 게이트로 못 막는다. YAML 파싱 테스트와 guard skip cascade 테스트는 구문과 `if` 조건만 보고, 명령 끝의 `|| true` 는 보지 않는다. cycle 1741 이 넣은 CI 단계는 감사(audit) 한 곳만 덮는다. 워크플로 전체에 `|| true` 36곳, `continue-on-error` 3곳이 있어 (2026-12-16 `grep -c` 실측) 일괄 금지 테스트는 넣지 않았다 — 36곳 중 어느 것이 신호를 가리는지는 아직 하나씩 보지 않았다.
>
> 2026-12-17 (cycle 1747) — `|| true` 와 `continue-on-error` 를 코드로 훑었다. 대부분 라벨 생성이고, 나머지도 빈 값 처리·재시도 중간 단계이거나 뒤에 별도 경보가 있다 (일일 수집은 부분 실패 이슈 단계가 있음). 새로 고칠 곳은 찾지 못했다. 실제 실패를 일으켜 본 것은 아니다.
>
> 2026-12-23 게이트 판단 (cycle 1863) — #20 의 게이트는 `pulls.merge(` 로 병합하는 job 만 봤다. GITHUB_TOKEN 으로 main 에 직접 `git push` 하는 job 이 4개 더 있는데 (auto-ingest · curate-routine · weekly-report · notify-workers) 검사 밖이었다. 실측: weekly-report 52주차(`6628c7df`)는 run #70 의 base 보다 앞이라 실제로 범위 밖이었고, 1826 이 수동으로 `workers: []` 태깅. 4개 모두 지금은 알림이 필요 없다 (main 직접 push 는 raw-sources/ 만이거나, 워커 대상이 아닌 reports/). 그래서 dispatch 를 넣지 않고 `notify-workers-trigger.test.mjs` 에 "main 에 push 하는 job 은 dispatch 하거나 `MAIN_PUSH_EXEMPT` 에 이유를 적는다" 검사를 추가했다 — 새 워크플로가 content/ 를 main 에 push 하면 이유 없이는 통과 못 한다. 가짜 워크플로로 실패 확인.
>
> 같은 날 발견: 이 문서의 표에 #15~#17 행이, 목록에 #19 가 빠져 있었다. 미반영 검사(`findUnreflected`)는 파일명이 본문 어디든 한 번 나오면 통과라서, 목록에만 있고 표에 없는 경우를 못 잡는다. 표와 목록을 둘 다 강제할지는 아직 정하지 않음 (지금은 손으로 맞춤).
>
> 2026-12-29 (cycle 1979) — 같은 누락 2회째: #21 이 표 행 끝에 이름만 있고 목록에서 빠졌는데 통과. 목록 쪽은 강제로 바꿨다 — `findUnreflected` 가 `](파일.md)` 링크만 반영으로 친다 (모든 카테고리가 이미 목록에 링크를 걸고 있어 기존 문서는 그대로 통과, 옛 문서에 돌리면 #21·#22 를 잡음). 표 행은 파일명을 안 쓰는 카테고리가 대부분이라 (5개 중 ci 만 일부) 강제하지 않는다.
