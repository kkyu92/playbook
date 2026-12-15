# [ci-github-actions] 워커별 루프에서 라벨 생성 오류를 삼켜 한 워커 전달 실패 — 사유 없는 "label not found"

**날짜**: 2026-12-15 (cycle 1705)
**발생 파일**: `.github/workflows/notify-workers.yml` ("Notify worker repos" 단계)
**관련 이슈/run**: #6213, run 49204822059 (#64)
**재발 여부**: 같은 워크플로의 "오류 삼킴" 2회째 — 1회째는 `git diff ... 2>/dev/null || true` ([2026-12-14](2026-12-14-push-policy-dependent-workflow-silent-death.md))

## 문제

cycle 1694 수정 뒤 첫 실제 run. blog-autopilot·moneyball 에는 `hub-update` 이슈가 만들어졌지만 `silver-autopilot` 에서 `could not add label: 'hub-update' not found` 로 job 실패. 21건 미전달.

## 원인

1. `silver-autopilot` 은 1694 에서 매핑에 처음 들어온 워커라 `hub-update` 라벨이 없었다 (기본 라벨 9개, 이슈 0건).
2. 라벨을 만드는 줄이 `gh label create ... 2>/dev/null || true` — 생성이 실패했는데 사유가 로그에 없다. 그래서 **왜** 실패했는지(가장 유력: `GH_PAT` 이 그 레포에 쓰기 권한 없음)는 이 run 로그로 확정 불가.
3. `set -e` 아래 워커 루프라 한 워커가 실패하면 뒤 워커는 시도조차 안 된다. 이번엔 실패 워커가 알파벳순 마지막이라 피해가 1곳에 그쳤을 뿐.
4. 복구 경로 없음 — run 을 다시 돌리면 성공했던 워커에 같은 내용이 중복 코멘트로 붙는다.

## 해결

- 라벨 존재를 `gh api repos/<repo>/labels/hub-update` 로 먼저 확인, 없을 때만 생성. 생성 실패 시 stderr 를 `::error::` 로 그대로 출력.
- 워커 1곳 전달을 `notify_one` 함수로 분리, 실패한 워커는 모아 두고 끝까지 돈 뒤 `exit 1`.
- `workflow_dispatch` 입력 `only_worker` 추가 — `gh workflow run notify-workers.yml -f base_sha=<before> -f only_worker=<worker>` 로 실패한 워커만 재전달. 수동 실행은 self-loop guard 제외 (HEAD 가 봇 커밋이어도 진행).
- self-report 이슈 본문에 실패 워커 이름과 재전달 명령 포함 (기존 본문은 run 링크뿐).
- 이번 누락분: 로컬에서 같은 diff 범위(`698cfdf4...e3c91fe2`)로 bucket 재현(21건 일치) → 라벨 생성 + silver-autopilot#2 수동 전달.
- 회귀 테스트 `scripts/__tests__/notify-workers-step.test.mjs` — 단계 셸을 YAML 에서 꺼내 가짜 `gh` 로 실행 (첫 워커 실패 시 나머지 전달 / 전부 성공 / only_worker).

## 남은 확인

수정본이 push 된 뒤 첫 run 에서 silver-autopilot 전달이 또 실패하면 이제 실제 오류 문구가 찍힌다. 403 이면 `GH_PAT` 범위에 `silver-autopilot` 추가가 필요 (secret 변경 = 사용자 영역).

## 후속 — 사유 확정 (2026-12-16, cycle 1725)

수정본 첫 run(#65, 49432126453, 이슈 #6218)에서 실제 오류 문구가 찍혔다: `GraphQL: Resource not accessible by personal access token (addComment)`. 라벨은 1705 에서 만들어 둬서 통과했고, 기존 이슈 #2 에 코멘트를 다는 호출이 거부됐다. 읽기(`gh issue list`)는 공개 레포라 통과한다 — 그래서 실패가 쓰기 호출에서만 난다.

- 원인: workflow secret `GH_PAT` 에 `kkyu92/silver-autopilot` 쓰기 권한이 없다. 토큰 범위 변경은 사용자 영역 → TODOS 에 등록. 고쳐지기 전까지 content 가 바뀌는 push 마다 이 워커 전달이 실패한다.
- 누락분(`0d89bdfd...7a5c2174`, 16건)은 로컬 인증으로 silver-autopilot#2 에 수동 전달.
- 워크플로 보완: 실패한 `gh` 호출의 출력을 `/tmp/notify-failed-reasons.txt` 에 워커별로 남기고 self-report 이슈 본문에 싣는다. 권한 거부 문구면 "GH_PAT 에 이 레포 Issues 쓰기 권한 없음" 안내를 덧붙인다. #6218 본문은 워커 이름뿐이라 이슈만 봐서는 무엇을 고칠지 알 수 없었다.
- 회귀 테스트 2건 추가 (코멘트 권한 거부 / 라벨 생성 실패 → reasons 파일 내용).

## 예방 체크리스트

- 여러 대상을 도는 루프는 대상별 실패를 모아 마지막에 실패 처리 — 순서에 따라 피해 범위가 달라지면 안 된다.
- "없으면 만든다" 류 준비 명령에 `2>/dev/null || true` 금지. 존재 확인과 생성을 분리하고 생성 실패는 출력.
- 새 대상(워커)을 매핑에 추가할 때 그 대상 쪽 전제(라벨, 토큰 권한)를 같이 확인.
- 실패 사유는 사람이 보는 곳(이슈 본문)까지 실어 보낸다 — run 로그에만 있으면 이슈를 본 사람이 로그를 다시 파야 한다.
- 부분 실패가 가능한 fan-out 에는 대상 하나만 다시 보내는 입력을 둔다.
