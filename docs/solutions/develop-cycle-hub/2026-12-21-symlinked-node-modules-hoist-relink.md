---
title: "재현용 복제본에 node_modules 심볼릭 링크 → pnpm 12 가 저장소 링크를 복제본 경로로 다시 걸어 dev 전체 500"
date: "2026-12-21"
category: develop-cycle-hub
recurrence: 2
status: prevention-pattern
---

# 복제본에 건 node_modules 링크가 저장소 의존성을 깨뜨림

## 문제

- **cycle 1827**: auto-ingest 경로 재현용으로 임시 복제본(`scratchpad/c`)을 만들고 저장소 `node_modules` 를 `ln -s` 로 걸었다. 그 안에서 `pnpm run ...` 을 부르자 pnpm 12 가 실행 전 의존성 확인으로 **진짜 저장소의** `node_modules` 링크를 복제본 경로로 다시 걸었다. 복제본을 지운 뒤 저장소 스크립트가 `ERR_MODULE_NOT_FOUND`.
- 1827 은 `pnpm install --frozen-lockfile --offline` 로 복구했다고 기록했고 `find node_modules -maxdepth 2` 로 최상위만 확인했다. 이 명령은 "Lockfile is up to date" 로 아무 링크도 다시 만들지 않는다.
- **cycle 1831~1832**: 남아 있던 호이스트 링크 `node_modules/.pnpm/node_modules/*` **789개 전부**가 지워진 복제본을 가리켰다. 선언하지 않은 의존성을 호이스트로 찾는 패키지(langium → `vscode-jsonrpc`)가 해석에 실패해 로컬 dev 의 `/`·`/wiki/*` 가 전부 500. ui-smoke·실화면 확인이 모두 막혔다.
- CI 는 새로 설치하고 vitest 는 langium 을 쓰지 않아 둘 다 정상이었다. 증상은 로컬 dev 화면에만 나타났다.

## 복구

```bash
rm -rf node_modules/.pnpm/node_modules
pnpm install --frozen-lockfile --offline --force   # --force 없으면 아무것도 안 고침
find -L node_modules node_modules/.pnpm/node_modules -maxdepth 2 -type l | wc -l   # 0 이어야 정상
```

## 사전 탐지

SessionStart 훅 `~/.claude-personal/hooks/git-remote-check.sh` 가 `find -L ... -type l` 로 깨진 링크 수를 세어 첫 화면에 복구 명령과 함께 알린다 (깨진 링크 2개를 심어 동작 확인).

## 예방

재현용 복제본·worktree 에는 저장소 `node_modules` 를 링크하지 않는다. 복제본에서는 `node scripts/...` 로 직접 부르거나, 따로 `pnpm install --frozen-lockfile --offline` 한다. develop-cycle-hub SKILL "성공 표시 실물 대조" 3단계에 같은 내용을 적었다.

## 교훈

복구를 확인할 때는 고장이 드러난 바로 그 경로(dev 화면, langium 해석)를 다시 연다. 다른 위치(`find -maxdepth 2`)만 보고 복구됐다고 적으면 고장이 남는다.
