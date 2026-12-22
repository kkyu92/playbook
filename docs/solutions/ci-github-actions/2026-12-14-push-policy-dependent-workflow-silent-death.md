# [ci-github-actions] Push 정책 전환 후 의존 워크플로가 조용히 멈춤 — PR 트리거 소멸 + 얕은 checkout

**날짜**: 2026-12-14 (cycle 1694)
**발생 파일**: `.github/workflows/notify-workers.yml`, `.github/workflows/auto-workers-tag.yml`(삭제)
**관련 커밋**: cycle 1692 (대시보드 ship 지표), cycle 1693 (auto-workers-tag 트리거 정지 발견), cycle 1694 (본 건)
**재발 여부**: 같은 뿌리 3회 — 2026-05-12 Push 정책(PR 없이 main 직접 커밋 + 회전 끝 batch push) 전환을 따라가지 못한 장치들

## 문제

허브→워커 push 채널(워커 레포 `hub-update` 이슈)이 2026-06-10 이후 6개월간 0건. 워크플로 run 은 전부 `success` 라 아무 경보도 없었다.

## 원인 (두 겹)

1. **트리거 소멸** — `workers:` frontmatter 를 채우던 `auto-workers-tag.yml` 이 `pull_request: closed` 트리거. PR 을 안 만드는 운영으로 바뀐 뒤 0회 실행 → 새 entry 는 전부 미태깅 → `notify-workers.mjs` 는 태그 있는 entry 만 알리므로 대상 0.
2. **얕은 checkout + 에러 삼킴** — `notify-workers.yml` 이 `fetch-depth: 5` 로 받고 `git diff "$BEFORE"...HEAD ... 2>/dev/null || true`. batch push 는 수십 커밋 단위(2026-12-14: 41커밋, content 491파일)라 before SHA 가 checkout 에 없음 → diff 실패 → 빈 결과 → "변경 없음 — skip" 후 `success`.

부수 갭: `workers.config.json` 에 `silver-autopilot` 을 등록했지만 워크플로 안 하드코딩 레포 표에는 없어 `[all]` entry 알림이 매번 그 워커만 빠짐.

## 해결

- 태깅을 `notify-workers.yml` 안으로 흡수: 신규(A) entry 중 `workers` 필드가 **없는** 것만 Gemini 로 분류해 한 줄 삽입(`scripts/auto-workers-tag.mjs`, 순수 로직 `scripts/lib/workers-tag.mjs`) → 봇 커밋 → 같은 job 에서 바로 알림. 같은 job 이라 GITHUB_TOKEN 커밋이 다른 워크플로를 못 깨우는 제약도 무관. OAuth(claude-code-action) 의존 제거.
- `fetch-depth: 0` + base SHA 가 없으면 `exit 1` (조용한 skip 대신 실패).
- 워커→레포 매핑을 `workers.config.json` 의 `workers.<name>.repo` 단일 소스로.

## 소급 범위 — 1694 이전 entry 는 태깅하지 않는다 (cycle 1854 결정)

2026-12-23 실측: content 1161편 중 1036편이 `workers` 필드 없음 (2026-04~12-14 추가분). 태깅은 1694 이후 신규(A) entry 에만 걸리고, 1826 이 12-15~21 누락 12건만 구출했다.

소급하지 않는 이유:
- 태깅 커밋은 수정(M) 파일로 잡혀 다음 batch push 때 `notify-workers` 가 전부 알린다. 1036편을 태깅하면 워커 `hub-update` 이슈에 수백 건이 한 번에 쌓인다 (moneyball 은 이미 140건 흡수 대기, cycle 1852)
- 1694 dry-run·이후 실측에서 태깅 결과의 절반가량이 `[]` — 알려도 워커 쪽 할 일이 없는 글이 다수
- 워커가 옛 지식이 필요하면 허브 검색(`pnpm run search`)으로 찾는다. push 채널은 새 지식 전달용

그래서 `workers` 필드가 없는 옛 entry 는 결함이 아니다. 다시 발견해도 일괄 태깅하지 않는다. 특정 글을 워커에 보내야 하면 그 글만 `workers:` 를 손으로 적는다.

## 예방 체크리스트 (운영 정책을 바꿀 때)

- `grep -l "pull_request" .github/workflows/` — PR 이벤트에만 반응하는 워크플로는 새 운영에서 트리거가 사라진다.
- `grep -n "fetch-depth" ` + `event.before` 를 같이 쓰는 워크플로 — push 단위가 커지면 depth 부족.
- `|| true` 로 감싼 git/gh 호출의 빈 결과를 "할 일 없음" 으로 해석하는 곳 — 실패와 무작업을 구분하라.
- 지표/대시보드가 세는 대상(PR 수 등)이 새 운영에서도 생기는지 (cycle 1692).
- ~~같은 사각지대 잔존: `auto-cross-update-shadow.yml`~~ → cycle 1696 폐기 (관찰 전용 실험, 실 성공 2회 후 7개월 0회, 산출물 PR 코멘트 소비자 없음). 같은 사각지대는 이제 `scripts/__tests__/workflow-yaml-parse.test.mjs` "PR 전용 트리거" 테스트가 자동으로 막는다.
