# [ci-github-actions] `pnpm audit ... || true` 가 critical 권고를 5개월 가림 — 허브 next 16.2.6

**날짜**: 2026-12-16 (cycle 1741)
**발생 파일**: `.github/workflows/ci.yml` ("Run pnpm audit" 단계), `package.json`, `pnpm-workspace.yaml`
**관련**: [journal 062 — npm audit endpoint 410](../../../content/journal/playbook-journal-062-ci-pnpm-audit-410-gone-npm-endpoint-incident-25-fi.mdx) (2026-07-16, `7a851da5d`), TODOS "moneyball CI fix — ws/vite 취약점"
**재발 여부**: "오류 삼킴으로 신호 소실" 계열 — 같은 디렉토리 [2026-12-14](2026-12-14-push-policy-dependent-workflow-silent-death.md), [2026-12-15](2026-12-15-notify-workers-label-create-error-swallowed.md) 에 이어 3번째. moneyball 도 같은 날 같은 방식(`continue-on-error: true`)으로 가려 둔 상태.

## 문제

2026-07-16 npm 감사 endpoint 가 410 을 돌려줘 CI 가 전부 막혔고, 그때 감사 단계를 `|| true` 로 바꿨다. endpoint 는 pnpm 12 에서 다시 동작하지만 `|| true` 는 그대로 남아, 그 뒤 올라온 권고가 한 번도 CI 를 멈추지 않았다.

2026-12-16 로컬에서 직접 돌린 결과 (수정 전):

| 범위 | critical | high |
|---|---|---|
| 허브 전체 | 7 | 46 |
| 허브 운영 의존성 (`--prod`) | 5 | — |
| moneyball 전체 | 4 | 27 |

허브 critical 5건(운영)은 모두 `next` 16.2.6 — `pnpm audit` 이 보여 준 제목 기준으로 이미지 최적화·`use cache` 경로의 인증 없는 원격 코드 실행 등, 패치 버전 16.4.1 이상. `package.json` 의 `^16.2.6` 은 2026-05-12 이후 그대로였다. (권고 내용 자체는 감사 출력만 봤고 원문을 따로 확인하지는 않았다.)

## 원인

1. 일시 장애(410)를 넘기려고 넣은 `|| true` 에 **되돌릴 조건**이 없었다.
2. 감사 실패가 inbound 이슈 135건+ 를 만든 이력 때문에 "감사 = 잡음" 으로 굳어, 가려진 뒤 아무도 결과를 다시 보지 않았다.
3. TODOS 의 해당 항목은 "CI 전체 블로킹" 이라고 적힌 채 6월에 멈춰 있었다 — 실제로는 7월부터 막지도 알리지도 않는 상태.

## 해결

- `next` 16.2.6 → 16.4.6 (critical 을 모두 벗어나는 가장 가까운 줄. moneyball 앱이 16.4.5 로 운영 중). `js-yaml`·`zod`·`vite` 범위 상향, 전이 의존성 9개는 `pnpm-workspace.yaml` overrides 로 패치 버전 고정.
- 결과: 허브 전체 critical 7 → 0, high 46 → 3. 남은 high 3건은 모두 `@xenova/transformers` 아래 `sharp` 0.32.6 (로컬 임베딩 스크립트용, 상위 패키지가 0.32 고정).
- CI 에 "운영 의존성 critical 취약점 차단" 단계 추가 — `--prod` + critical 만 실패 처리, 감사 응답을 해석 못 하면 경고만 남기고 통과 (410 재발 시 CI 가 다시 막히지 않게). 기존 `|| true` 단계는 참고 출력용으로 유지.
- 로컬 확인: 수정 전 lockfile 에서 새 단계 판정값 5 (실패), 수정 후 0 (통과), 깨진 응답 -1 (경고).

## 남은 확인

- push 뒤 첫 CI run 에서 새 단계가 "운영 의존성 critical 0건" 을 찍는지.
- prod 는 402 로 막혀 있어 배포본 동작은 못 봤다. 로컬 `next start` 로 `/`, `/wiki`, 위키 글 1개, `/dashboard`, `/api/og`, `/feed.xml`, `/sitemap.xml` 200 과 `/admin` → 로그인 이동, `/api/admin/entries` 401 만 확인.
- `eslint-config-next` 는 16.2.2 그대로 — 16.4.6 으로 올리면 `react-hooks/set-state-in-effect` 오류 3건 (`knowledge-graph.tsx:95`, `search-dialog.tsx:56,87`) 이 나와 이번엔 올리지 않았다.
- moneyball 쪽은 워커 리포 몫 (TODOS 참조).

## 후속 — 허브 prod 점검 경로 반쪽 수정 (2026-12-23, cycle 1869)

이 커밋이 `gemini-key-health.yml` hub-prod job 의 점검 경로를 `/login` → `/admin/login` 으로 바꿨지만, 같은 job 의 이슈 본문 `**확인 URL**: ${SITE}/login` 은 그대로 남았다. #6217 에 매일 붙는 코멘트가 없는 경로를 안내하고 있었다 (402 가 풀린 뒤 누르면 404). 경로가 세 곳(점검·이슈 안내·회복 코멘트)에 따로 적혀 있었고 job 에 테스트가 없었다.

- job `env.PROBE_PATH` 하나로 모으고 세 곳이 그 값을 쓰게 함.
- 함께 발견: `CODE=$(curl ... -w "%{http_code}" ... || echo 000)` — 접속 실패 시 curl 이 이미 `000` 을 찍어서 `000000` 이 된다 (로컬 재현). `|| true` + 빈 값 기본값으로 교체.
- 회귀 테스트 6건 (`scripts/__tests__/gemini-key-workflows.test.mjs`): 두 단계 셸을 가짜 `curl`·`gh`·`sleep` 으로 실행 + `PROBE_PATH` 가 `src/proxy.ts` 의 인증 예외 경로와 같은지. 수정 전 워크플로로 돌리면 2건 실패 확인.
- 실제 응답 (로컬 `next dev`): `/admin/login` 200, `/login` 404, `/admin` 307.
