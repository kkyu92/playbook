---
title: "INDEX.md rebase conflict — BRANCHED 상태에서 자동 재생성으로 해소"
date: "2026-06-11"
category: develop-cycle-hub
recurrence: 4
status: automated
---

# INDEX.md rebase conflict — auto-regenerate

## 문제

허브 BRANCHED 상태 (origin/main N ahead + local M ahead) 에서 moneyball auto-ingest PR 또는 hub cycle commit 이 동시에 INDEX.md 를 수정하여 rebase/merge 시 충돌 발생.

증상:
```
CONFLICT (content): Merge conflict in INDEX.md
Auto-merging INDEX.md
```

충돌 내용: 타임스탬프 라인, 엔트리 목록 순서, connections 섹션 diff.

## 원인

INDEX.md 는 `node scripts/generate-content-manifest.mjs` 자동 생성 파일. moneyball PR squash merge + hub cycle commit 이 각자 다른 엔트리/connections 으로 INDEX.md 를 갱신 → 3-way merge 불가 충돌.

## 해결

INDEX.md 는 **생성 파일** — 수동 충돌 해소 X. 재생성이 항상 최선:

```bash
node scripts/generate-content-manifest.mjs
git add INDEX.md
git rebase --continue  # 또는 git commit (merge 경우)
```

`generate-content-manifest.mjs` 는 현재 `content/` 상태에서 완전 재생성.
충돌 측 변경사항 무시해도 됨 — 전체 재계산이라 data loss 없음.

## 사전 탐지

```bash
# rebase/merge 전 INDEX.md 충돌 리스크 확인
git diff origin/main -- INDEX.md | wc -l  # 0 이 아니면 충돌 가능
```

BRANCHED (origin N ahead) 상태에서 INDEX.md 수정 사이클 직후 rebase 시도 = 충돌 확률 높음.

## 체크리스트

- [ ] `git rebase origin/main` 또는 `git merge origin/main` 전 BRANCHED 여부 확인
- [ ] INDEX.md 충돌 발생 시 `git checkout -- INDEX.md` 후 `node scripts/generate-content-manifest.mjs` 실행
- [ ] 재생성 후 entry 수 확인 (`grep "## 엔트리" INDEX.md`)

## 재발 이력

| 날짜 | 커밋 | 원인 |
|---|---|---|
| 2026-05-XX | `36a629b` | merge origin/main — INDEX.md regenerate + orphan link 제거 |
| 2026-05-XX | `59bfecc` | merge: origin/main — INDEX regen |
| 2026-06-10 | `3bf455e` | cycle 1084 fix-incident — PR #1449 journal-053 rebase conflict |
| 2026-12-18 | batch-push FAIL | 배치 push 의 rebase 가 INDEX.md 충돌에서 멈춤. 같은 rebase 안에 `connections:` 한 줄 충돌 3건도 있었음 (로컬 curate 가 연결을 교체, 원격 Daily Ingest 가 연결 추가) |

## 자동화 (cycle 1785)

`scripts/resolve-rebase-conflicts.mjs` 가 rebase 중 멈춘 충돌에서 두 종류만 푼다. 그 외 파일이 하나라도 충돌하면 아무것도 안 하고 exit 1.

- `INDEX.md` → `generate-content-manifest.mjs` 로 재생성
- `.mdx` 에서 frontmatter `connections: [...]` 한 줄만 양쪽이 다르게 바꾼 경우 → 3-way 집합 병합 (한쪽이 뺀 연결은 빼고, 더한 연결은 모두 남김). 나머지 줄은 `git merge-file` 이 깨끗이 합쳐질 때만

`~/.develop-cycle-hub/batch-push.sh` 가 rebase 전에 이 스크립트를 임시 위치로 복사해 두고 (rebase 중 작업 트리는 스크립트가 없는 과거 커밋일 수 있음) 충돌마다 돌린다. 12-18 실패 상태(로컬 41 / 원격 2)를 그대로 재현해 12번 해소, 이후 lint strict · vitest 634 · validate 1153 통과 확인.

### 복사본에서 아무것도 안 하던 문제 (cycle 1800)

위 "12번 해소" 확인은 해소기를 리포 경로에서 직접 실행했다. 실제 batch-push 는 `mktemp -d` 폴더(`/var/folders/...`)의 복사본을 실행하는데, 진입점 판정이 `process.argv[1] === fileURLToPath(import.meta.url)` 문자열 비교라 macOS 의 `/var` → `/private/var` 링크 때문에 `main()` 이 안 돌고 exit 0 으로 끝났다. batch-push 는 이를 해소 성공으로 보고 `rebase --continue` 를 100회 반복한 뒤 실패한다.

- 진입점 판정을 `realpathSync` 비교로 바꾸고, 심볼릭 링크 경로에서 복사본을 실행하는 회귀 테스트 추가
- batch-push.sh: 임시 경로를 `pwd -P` 로 받고, 해소기가 0 인데 `--diff-filter=U` 가 남으면 즉시 중단
- **검증은 실제 호출 경로 그대로**: batch-push 와 같은 mktemp 복사본 + 같은 루프로 rebase 시뮬레이션 (로컬 74 / 원격 2 → 12회 해소, 이후 tsc · eslint · lint strict · vitest 678 · validate 통과)

## 관련

- Solution: `2026-05-14-fake-batch-anti-pattern.md`
- Wiki: `content/harness-engineering/drift-detection-methodology.mdx`
- CLAUDE.md: 드리프트 감지 프로토콜 Level 0 (`git fetch origin`)
