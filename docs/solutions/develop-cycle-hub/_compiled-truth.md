# [develop-cycle-hub] Compiled Truth

## 종합 (8건, 최종 갱신 2026-12-27)

- **재발 횟수**: 8개 패턴, 합계 10건 (#7 은 SE #511 에 이은 2nd, #8 은 cycle 1800 에 이은 2nd)
- **현재 최선 해결책**: 각 패턴별 방어 (아래 요약)
- **코드 게이트 승격**: ✅ 패턴 #2 — `scripts/lib/develop-cycle-hub-check.mjs` `checkConnectionPrefix()` + `lint-content.mjs` 통합 (2026-06-15, cycle 1097) · ✅ 패턴 #8 — `scripts/__tests__/is-main.test.mjs` 가 `scripts/*.mjs` 의 `file://${process.argv[1]}` 문자열 비교를 grep 해 0건 강제 (2026-12-27, cycle 1943)
- **마지막 발생**: 2026-12-27 (진입점 판정 경로 문자열 비교가 generate-lesson·coverage-analyzer 에 남음, cycle 1943)

### 주요 교훈 요약

| # | 문제 | 핵심 해결 | 반복? |
|---|------|-----------|-------|
| 1 | 본 메인 1-session-N-cycle 룰 위반 + empty commit fake batch | SKILL.md `1-session-1-cycle` + dispatch signal next_n 매 cycle 강제 | 2nd 재발 (cycle 495-585, hub 495-585) |
| 2 | connections slug `<category>/<slug>` 접두사 누락 → orphan | MDX connections 작성 시 `<category>/` prefix 필수 체크 ✅ `checkConnectionPrefix()` 코드 게이트 완료 | 2nd 재발 (cycle 1083 4건 수정) |
| 3 | INDEX.md rebase conflict (BRANCHED + auto-ingest PR 동시 수정) | `node scripts/generate-content-manifest.mjs` 재생성으로 즉시 해소 | 3rd+ 재발 (merge 마다 간헐적) |
| 4 | active-cycle PID 오박제 (Claude Bash 안 `pgrep -P` blind → caffeinate/타 세션 PID) | SKILL 스니펫 pgrep 제거 → `$$` 조상 체인 `ps` 탐색 + comm 검증 출력 | 2nd 재발 (cycle 1625 수정 미동작 → 1634) |
| 5 | 무인 claude 실행이 설정 기본 모델을 따라가다 모델 한도에 걸림 | 실행마다 `--model` 지정 + 점검 로그에 한도 원인 표시 | 허브 1회, 워커 오분류 5회 |
| 6 | 임시 복제본에 node_modules 심볼릭 링크 → pnpm 12 가 진짜 링크를 복제본으로 재연결 | 복제본에선 `node scripts/...` 직접 실행, 복구는 `--force` 재설치 | 2nd (1827 → 1832) |
| 7 | 스킬 문서가 이 환경 목록에 없는 스킬 이름을 불러 단계가 조용히 빠짐 | 위임 대신 직접 수행, 이름은 현재 스킬 목록과 대조 | 2nd (SE #511 → 1858 handoff) |
| 8 | 진입점 판정을 `import.meta.url` 과 `argv[1]` 문자열로 비교 → 복사본·링크·공백 경로에서 본체 건너뛰고 exit 0 | `scripts/lib/is-main.mjs` (realpath 비교) + grep 테스트 게이트. 한 파일만 복사돼 실행되는 `resolve-rebase-conflicts` 만 인라인 유지 | 2nd (1800 → 1943) |

### 메타 패턴

1. **생성 파일 = 수동 충돌 해소 X**: INDEX.md / content-manifest.json 처럼 스크립트 생성 파일은 충돌 시 재생성이 항상 최선. 3-way merge 시도 = 시간 낭비.
2. **BRANCHED steady-state = 간헐 충돌 구조**: moneyball auto-ingest + hub cycle = 양방향 분산 구조. R6 (merge/rebase) 시점마다 INDEX.md 충돌 가능. `generate-content-manifest.mjs` 를 R6 후처리 표준 step 으로 인식.
3. **commit body 강제 박제 = 자기 검열 방어**: fake batch 패턴은 SKILL 룰이 있어도 context 누적 시 재발. dispatch signal 구조 (매 cycle next_n 박제) 가 외부 강제 메커니즘으로 더 강건.

4. **fallback 체인은 결함을 가린다**: 앞 분기 silent 실패 시 뒤 분기가 그럴듯한 값을 반환 → "수정 완료" 착시. 결과 검증 출력을 스니펫 끝에 강제 (cycle 1625→1634).

5. **1차 수정은 파일 하나, 재발은 같은 관용구의 다른 파일**: #4·#8 모두 고친 곳만 고치고 같은 패턴을 grep 하지 않아 2nd 가 났다. 수정 커밋에 패턴 grep 테스트를 같이 넣어야 3rd 를 막는다.

## 개별 솔루션 목록

1. [fake-batch-anti-pattern](2026-05-14-fake-batch-anti-pattern.md) — 1-session-N-cycle 위반 + empty commit
2. [connections-slug-orphan-category-prefix](2026-05-20-connections-slug-orphan-category-prefix.md) — orphan 링크 category 접두사 누락
3. [index-md-rebase-conflict-auto-regenerate](2026-06-11-index-md-rebase-conflict-auto-regenerate.md) — INDEX.md 충돌 → 재생성 해소
4. [active-cycle-pid-pgrep-blind](2026-12-10-active-cycle-pid-pgrep-blind.md) — pgrep blind → 잘못된 PID 박제, fallback 이 결함 은폐
5. [unattended-claude-default-model-limit](2026-12-17-unattended-claude-default-model-limit.md) — 기본 모델 한도로 예약 사이클 0개
6. [symlinked-node-modules-hoist-relink](2026-12-21-symlinked-node-modules-hoist-relink.md) — 복제본 node_modules 링크가 진짜 링크를 깨뜨림
7. [skill-delegation-to-unlisted-skill](2026-12-23-skill-delegation-to-unlisted-skill.md) — 없는 스킬로 위임해 handoff save 가 조용히 실패
8. [entry-point-check-path-string-compare](2026-12-27-entry-point-check-path-string-compare.md) — 진입점 문자열 비교로 복사본 실행이 조용히 무동작
