# [ci-github-actions] `gh run view --log` / `--log-failed` 가 빈 출력 — 로컬 gh 가 새 로그 압축 형식을 못 읽음

**날짜**: 2026-12-27 (cycle 1947)
**발생 파일**: 로컬 `gh` CLI (2.67.0). 안내하는 곳: `scripts/find-failing-workflows.mjs` 이슈 본문의 `로그:` 줄, `.claude/commands/gemini-smoke-test.md`, 위키 글 몇 편
**재발 여부**: 3회째 — cycle 1795 (gemini-smoke-test 가 "빈 출력을 돌려주는 경우가 있어" 로 API 우회만 하고 원인 미기록), cycle 1944 (일일 수집 로그를 API 로 받음 — "gh run view --log 는 빈 출력"), 이번에 원인 확인

## 문제

실패한 run 51840828380 (notify-workers) 에서:

```
$ gh run view 51840828380 --log-failed | wc -c
0
$ gh run view 51840828380 --log | wc -c
0
```

오류 메시지도, 0 이 아닌 종료 코드도 없다. 그런데 잡 로그 API 는 90KB 를 돌려준다:

```
$ gh api repos/kkyu92/playbook/actions/jobs/160270954613/logs | wc -c
90027
```

`find-failing-workflows.mjs` 가 만드는 self-report 이슈는 `로그: gh run view <id> --log-failed` 를 안내하므로, 이슈를 보고 그대로 따라 하면 "로그 없음" 으로 보인다.

## 원인

run 로그 압축 파일(`/actions/runs/<id>/logs`)의 구조가 바뀌었다. 지금은 단계별 파일 없이 잡 하나당 파일 하나다:

```
0_notify.txt          (잡 전체 로그)
notify/system.txt
```

gh 2.67 은 `notify/1_<단계 이름>.txt` 같은 단계별 파일을 찾아 단계에 붙이므로 매칭되는 파일이 없으면 아무것도 출력하지 않는다. 최신 gh (2.108.0 실측) 는 같은 run 에서 108,903 바이트를 출력한다 (단계 이름은 `UNKNOWN STEP` 로 표시).

## 해결

```bash
brew upgrade gh      # 2.67.0 → 2.108.0
gh run view 51840828380 --log-failed | wc -c   # 108903
```

`gh auth` 는 keyring 에 있어 업그레이드 뒤에도 그대로 로그인돼 있다.

gh 를 올릴 수 없는 환경에선 잡 로그 API 를 쓴다 (gh 버전과 무관):

```bash
for J in $(gh api "repos/{owner}/{repo}/actions/runs/<run-id>/jobs" -q '.jobs[] | select(.conclusion=="failure") | .id'); do
  gh api "repos/{owner}/{repo}/actions/jobs/$J/logs"
done
```

## 사전 탐지 방법

- `gh run view <id> --log` 가 0 바이트인데 run 이 실제로 돌았다면 (jobs 의 steps 가 있으면) 로그가 없는 게 아니라 gh 가 못 읽는 것이다. 먼저 `gh --version` 과 `brew outdated gh` 확인
- 새 장비로 옮길 때 gh 를 brew 기본값 그대로 두면 오래된 버전이 남는다 (12-09 장비 이전 때 2.67 이 그대로 남은 경우). 장비 이전 점검 목록에 `brew outdated gh` 포함
- 자동 검사는 넣지 않았다: 로그를 읽는 허브 스크립트·워크플로는 없고 (GitHub 러너의 gh 는 최신), 소비자는 사람·사이클 세션뿐이다
