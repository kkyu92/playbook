# [ci-github-actions] 로컬 전용 fix 가 unpush 상태라 origin 기반 신규 브랜치마다 같은 버그 재발

**날짜**: 2026-11-09
**발생 파일**: `scripts/__tests__/coverage-analyzer.test.mjs` (증상 재발 파일), 근본원인은 git push 상태
**관련 PR/커밋**: 로컬 fix = `727642ed` (cycle 1603, 2026-11-03) — **origin/main 에 미도달**. 재발 관측 PR: #5693(2026-11-08), #5644, #5635, #5589 (전부 test-and-build fail, 동일 assertion)
**재발 여부**: 동일 assertion 4회+ 재발 (최초 1603 fix 이후 daily-ingest PR 마다 매일 재발 중 — fix 가 origin 에 없어서 "고쳤지만 안 고쳐진" 상태 지속)

## 문제

`daily-ingest-geeknews.yml` 이 매일 생성하는 `auto-ingest/geeknews-*` PR 의 CI `test-and-build` 가 전부 동일 assertion 으로 fail:

```
FAIL scripts/__tests__/coverage-analyzer.test.mjs > analyzeCoverage — gap ranking > empty 카테고리 gapScore 가장 높음
AssertionError: expected 1 to be +0
```

cycle 1603 에서 이미 "root cause = `makeEntry` 기본 date 하드코딩(`2026-04-01`) → 7개월 경과로 monthsStale 역전" 으로 진단 + 수정 완료(commit `727642ed`, 동적 `TODAY` 적용) — 그런데도 cycle 1609(2026-11-09) 진단 시점까지 **같은 에러가 매일 그대로 재발**.

## 원인

`727642ed` 는 **local main 브랜치에만 존재**하고 origin/main 에는 push 된 적 없음 (`git merge-base --is-ancestor 727642ed origin/main` → `NO`). develop-cycle-hub zero-touch 정책("commit = 자유 / push = batch 사용자 영역") 때문에 로컬 커밋이 106개+ 쌓인 채 batch push 대기 중 — 그 안에 이 fix 도 포함.

`daily-ingest-geeknews.yml` 은 매일 **origin/main 기준**으로 새 브랜치(`auto-ingest/geeknews-YYYYMMDD-HHMM`)를 만들기 때문에, origin/main 에 없는 fix 는 아무리 로컬에서 "완료" 처리해도 매일 생성되는 신규 브랜치에 전혀 반영되지 않음 — 로컬 커밋 존재 여부와 실제 CI 통과 여부가 분리된 상태로 영구 재발.

**구조적 함정**: "fix-incident 체인이 commit 을 만들면 해결됐다" 는 암묵적 가정이 zero-touch Push 정책(배치 push) 과 충돌 — **push 안 된 fix 는 origin 기준으로 동작하는 모든 자동화(daily-ingest, 워커 PR 등)에 대해 사실상 "안 고친 것"과 동일**.

## 해결

단기: 이 symptom 자체는 이미 로컬에 fix 존재 — **batch push 시점에 자동 해소**. 추가 코드 수정 불필요.

재발 방지(장기, 사용자 결정 영역 — 자율 변경 X):
- Push 정책의 배치 주기를 단축하거나, "CI-breaking fix" 류는 batch 대기 예외로 즉시 push 허용하는 서브 룰 검토 여지 있음 (현재 SKILL.md 는 예외 없음 — 사용자 판단 필요)
- 또는 `daily-ingest-geeknews.yml` 가 origin/main 대신 "로컬 fix 포함 최신 ref" 를 쓰게 할 방법은 없음 (GH Actions 는 origin 만 봄) — 결국 push 타이밍 문제로 귀결

## 사전 탐지 방법

- fix-incident 체인에서 "코드 수정 완료" 처리 전, **origin 기준으로도 실제 반영되는지** 확인: `git merge-base --is-ancestor <fix-commit> origin/main`
- 같은 症狀이 fix 이후에도 재발하면 제일 먼저 "fix 가 origin 에 도달했는가" 부터 확인 (로컬 git log 만 보고 "이미 고쳤는데 왜 재발?" 로 헤매지 않기)

## 체크리스트

- [ ] fix-incident 체인에서 수정 commit 생성 후 `git log --all --grep` 대신 `git merge-base --is-ancestor <sha> origin/main` 로 origin 도달 여부 검증
- [ ] 동일 symptom 재발 시 "로컬 fix 존재하지만 unpushed" 케이스를 R6(사용자 batch push 영역) 로 분류하고 재조사 생략 — 중복 조사 비용 차단

## 관련

- TODOS.md `[P0] git BRANCHED` 계열 섹션 — 로컬/origin divergence 누적 배경
- SKILL.md 실패모드 표 — "SE 완료 주장이 실제로 커밋 안 됨" 과 자매 패턴(이번엔 "커밋은 됐지만 push 안 됨")
- 원 fix: commit `727642ed` (cycle 1603)

## 후속 — 누적 피해 실측 (cycle 1626, 2026-12-10)

"push 전까지 CI red 는 예상된 noise — 재조사 불필요" 판단의 **숨은 비용**: CI red 인 auto-ingest PR 은 auto-merge 되지 않고 **조용히 open 누적**. 해소(12-07 merge)까지 **41건 / 신규 entry 149건 + cross-update 1191건**이 main 밖에 갇혔다. 2차 피해로 gap-pull 이 매일 같은 (미반영) coverage 를 보고 같은 갭을 재충전 → 74건 중 상당수가 근사 중복.

- 구출: update-branch 불가 (cross-update 충돌) → 신규 파일만 `git show <branch>:<path>` 로 import. scout 71 + journal 4 채택, gap-pull 74 skip.
- 재발 방지: `daily-ingest-geeknews.yml` `Stale auto-ingest PR alert` — 2일 초과 open auto-ingest PR 을 inbound issue 로 fail-loud.
- 교훈: "red 지만 원인 알고 있음" 은 **산출물이 쌓이는 파이프라인**에서는 noise 가 아니라 backlog. 원인 확정과 별개로 누적량을 세는 경보가 필요.
