# [develop-cycle-hub] 진입점 판정을 경로 문자열로 비교해 복사본·링크·공백 경로에서 CLI 가 아무것도 안 하고 exit 0

**날짜**: 2026-12-27
**발생 파일**: `scripts/generate-lesson.mjs`, `scripts/coverage-analyzer.mjs` (1차: `scripts/resolve-rebase-conflicts.mjs`)
**관련 PR/커밋**: cycle 1800 `6ee800a3` (1차), cycle 1943 (2차)
**재발 여부**: 2nd 재발

## 문제

`if (import.meta.url === \`file://${process.argv[1]}\`) main();` 로 직접 실행 여부를 판정하던 스크립트가, 실행 경로에 따라 본체를 건너뛰고 exit 0 으로 끝난다. 오류도 출력도 없어 성공처럼 보인다.

- 1차 (cycle 1800): batch-push 가 rebase 충돌 해소기를 mktemp 복사본(`/var/...`, macOS 에서 `/private/var` 링크)에서 실행 → 해소 "성공" 인데 충돌이 그대로 남아 rebase 100회 반복 후 실패. 그 파일만 고쳤다.
- 2차 (cycle 1943): 같은 비교가 `generate-lesson`·`coverage-analyzer` 에 남아 있었다. 공백 든 경로·심볼릭 링크 경로 복제본에서 `node scripts/generate-lesson.mjs bogus-mode` → 출력 없이 rc=0 (정상 경로에선 `❌ Unknown mode` rc=1).

## 원인

`import.meta.url` 은 심볼릭 링크를 푼 실제 경로를 URL 인코딩(`%20`, 한글 `%EA..`)한 값이고, `process.argv[1]` 은 사용자가 준 경로를 그대로 절대 경로로 만든 값이다. 두 값이 같은 건 "링크 없음 + ASCII·공백 없음" 경로뿐이다. 1차 수정이 파일 하나에 판정을 인라인으로 넣어, 같은 패턴을 쓰는 다른 파일을 찾지 않았다.

## 해결

`scripts/lib/is-main.mjs` 의 `isMain(import.meta.url)` — 양쪽을 `fs.realpathSync` 로 풀어 비교, argv[1] 없거나 없는 경로면 false. generate-lesson·coverage-analyzer·new-entry·pat-required-access 가 사용.

예외: `resolve-rebase-conflicts.mjs` 는 인라인 판정 유지. batch-push.sh 가 `git show main:<파일>` 로 **그 파일 하나만** 꺼내 실행하므로 상대 경로 import 를 넣으면 ERR_MODULE_NOT_FOUND (기존 복사본 실행 테스트가 이것을 잡았다).

## 사전 탐지 방법

- `scripts/__tests__/is-main.test.mjs` 가 `scripts/*.mjs` 에서 `file://${process.argv[1]}` 문자열 비교를 grep 해 0건이어야 통과
- 같은 테스트가 공백·한글 폴더와 그 심볼릭 링크에서 실제로 `node` 를 띄워 판정 확인
- 공용 lib 로 옮길 때: 그 스크립트가 한 파일만 복사돼 실행되는 곳이 있는지 `grep -rn "git show.*scripts/" ~/.develop-cycle-hub .github` 로 먼저 확인
