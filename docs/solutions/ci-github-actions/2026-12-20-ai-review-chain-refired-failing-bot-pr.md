# [ci-github-actions] 실패한 봇 PR 에 재발화 빈 커밋이 계속 쌓임 — ai-review-chain 에 멈춤 조건이 없음

**날짜**: 2026-12-20 (cycle 1805)
**발생 파일**: `.github/workflows/ai-review-chain.yml`
**재발 여부**: 4회 (PR #5456 / #5461 / #5485 / #5951, 2026-11-02 ~ 12-10)

## 문제

Journal 092~095 PR 이 Test Gate 에서 실패한 채 열려 있는 동안, 워커 이벤트로 `🔄 Auto-Ingest from Worker` 가 끝날 때마다 `ai-review-chain` 이 같은 PR 에 빈 커밋을 올렸다. 그때마다 `ai-review.yml` 이 다시 돌아 같은 실패 코멘트를 남겼다.

| PR | 열린 기간 | 커밋 | 코멘트 |
|---|---|---|---|
| #5485 (Journal 094) | 11-03 ~ 12-10 | 100 | 377 |
| #5951 (Journal 095) | 11-24 ~ 12-10 | 100 | 112 |

chain 실행은 전부 success 라 아무 경보도 없었다. 사이클 1626 이 12-10 에 새 파일만 main 으로 옮기고 PR 4개를 닫았지만 원인은 그대로 남았다.

## 원인

chain 은 "봇 워크플로가 끝났다 → 열린 봇 PR 중 가장 최근 것에 빈 커밋" 만 한다. PR 내용이 바뀌었는지 보지 않는다. 그래서 Test Gate 가 실패한 PR 은 내용이 그대로인데도 auto-ingest 가 돌 때마다 다시 시험됐다.

## 해결

대상 PR 의 HEAD 커밋 메시지가 이미 `chore(trigger): re-fire ai-review` 면 건너뛴다. 봇이 새 커밋을 올리면 HEAD 가 바뀌므로 그때는 다시 발화한다. 막힌 PR 은 `daily-ingest-geeknews.yml` 의 stale PR 경보(생성 2일 초과)가 이슈로 알린다.

## 예방

- `scripts/__tests__/ai-review-chain-step.test.mjs`: 워크플로의 단계 스크립트를 그대로 꺼내 가짜 `gh` 로 실행한다. HEAD 가 재발화 커밋이면 `head=` 가 비어야 한다
- 자동 재시도 루프에는 "입력이 바뀌었을 때만" 조건을 둔다. 같은 입력 재시도는 결과가 같다

## 확인 방법

```bash
# 최근 chain 이 빈 커밋을 올린 횟수 (12-10 이후 200회 중 8회, 모두 geeknews 첫 발화)
gh run list --workflow ai-review-chain.yml --limit 50 --json databaseId -q '.[].databaseId' \
  | xargs -I{} gh run view {} --json jobs -q '[.jobs[].steps[]|select(.name=="Empty commit to re-fire ai-review")|.conclusion]|join(",")' \
  | sort | uniq -c
```
