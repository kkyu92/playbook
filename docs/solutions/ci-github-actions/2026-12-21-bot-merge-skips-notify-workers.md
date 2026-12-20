# [ci-github-actions] 봇이 병합한 Daily Ingest 글이 워커 태깅·알림에서 매번 빠짐

**날짜**: 2026-12-21 (cycle 1826)
**발생 파일**: `.github/workflows/ai-review.yml`, `.github/workflows/notify-workers.yml`
**재발 여부**: 같은 뿌리(GITHUB_TOKEN 재귀 방지) 3회째 — Vercel 배포 미발동(Journal 021), `ai-review.yml` 미발동(위키 `github-token-anti-recursion-ghat-pat-workflow-trigger`), 이번 notify-workers

## 문제

2026-12-13~20 Daily Ingest 로 들어온 새 글 17건(보관 제외 11건 + 주간 리포트 1건)이 frontmatter `workers:` 없이 남았고 어느 워커에도 알림이 가지 않았다. notify-workers 실행 기록은 정상(실패는 silver-autopilot 권한 문제뿐)이라 경보도 없었다.

## 원인

1. Daily Ingest PR 은 `ai-review.yml` 이 `GITHUB_TOKEN` 으로 squash 병합한다 → `notify-workers.yml` 의 push 트리거가 깨어나지 않음
2. 다음에 사람이 push 하면 notify-workers 의 `github.event.before` 는 이미 그 병합을 포함한 origin HEAD → diff 범위 밖
3. cycle 1694 부터 workers 태깅도 notify-workers 안에서 하므로, 알림만이 아니라 태깅까지 빠짐

확인: 12-19 Daily Ingest `5ad88e74` 는 run #68 head(`3be9ebbc`) 뒤, run #69 base(`599bb198`) 앞 — 어떤 실행 범위에도 없음.

## 해결

- `ai-review.yml`: 병합 step 이 병합 SHA 를 출력하고, 바로 뒤 step 이 `gh workflow run notify-workers.yml -f base_sha=<sha>~1` 실행. `workflow_dispatch` 는 GITHUB_TOKEN 으로도 새 run 을 만든다. 권한 `actions: write` 추가
- 누락분 12건은 로컬에서 `scripts/auto-workers-tag.mjs` 로 태깅해 커밋 — batch push 때 수정 파일로 잡혀 알림이 나간다

## 예방

- `scripts/__tests__/notify-workers-trigger.test.mjs`: PR 을 병합(`pulls.merge(`)하는 모든 job 에 병합 뒤 notify-workers dispatch 가 있어야 통과
- GITHUB_TOKEN 으로 main 을 바꾸는 단계를 추가할 때는 그 뒤에 돌아야 하는 push 트리거 워크플로를 전부 찾아 dispatch 로 직접 깨운다 (`grep -l "branches: \[main\]" .github/workflows/*.yml`)
