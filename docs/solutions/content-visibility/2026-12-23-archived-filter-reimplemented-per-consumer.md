# [content-visibility] 보관·초안·리포트 필터를 소비자마다 따로 구현해 하나씩 빠짐

**날짜**: 2026-12-23
**발생 파일**: 홈 그래프 생성기, `/dashboard`, sitemap, `generate-weekly-report`, `notify-workers.mjs`, `backfill-bidirectional.mjs`, `coverage-analyzer.mjs`
**관련 커밋**: cd2fe985 (1835), 8a4cd0f3 (1838), df7dd889 (1839), 90af800a (1840), e8bd94bf (1841), ad02d939 (1844), 90113c08 (1845), 568c1b95 (1846), cycle 1868 가드
**재발 여부**: 8회 재발 (cycle 1835~1846, 12일 사이)

## 문제

content 를 읽는 곳마다 "무엇을 셀지" 를 각자 정했다. 한 곳이 거르면 다른 곳은 안 거른다. 증상은 매번 달랐지만 모양은 같았다.

| cycle | 소비자 | 빠진 필터 | 결과 |
|---|---|---|---|
| 1835 | `/dashboard` Stale | journal·reports | 상단에 Journal 000~002, 348건 중 70건이 대상 아님 |
| 1838 | 홈 지식 그래프 | archived | 노드 349개·간선 2220개가 보관 글 |
| 1839 | 그래프 생성기 | draft (NODE_ENV 분기) | production 빌드에서만 초안 519편 사라짐 |
| 1840 | 카테고리 목록·sitemap | reports | 주간 리포트 33편이 Harness Engineering 목록에 섞임 |
| 1841 | gap-pull 갭 계산 | reports | "AI 성과 리포팅" 변주 15편 생성, 8편 중복 보관 |
| 1844 | 주간 리포트 | archived·reports | 보관 글을 "이번 주 학습" 으로 셈 |
| 1845 | 허브→워커 알림 | archived | 보관 글을 "흡수 대기" 로 전송 |
| 1846 | 역방향 연결 보강 | archived | 보관 글로 가는 연결 1407개 되살림, 기존 227개 삭제 |

## 원인

1. **공개/활성의 정의가 소비자 안에 있다.** cycle 1645 가 `archived` 판정을 `scripts/lib/entry-status.mjs` 로 모았지만, 그 뒤 고친 1841·1844·1845 는 `status === "archived"` 를 다시 직접 적었다 (cycle 1868 에서 5곳 확인: coverage-analyzer, weekly-report 2곳, notify-workers, ui-smoke). 한 곳에 모아 놓아도 새 코드가 그것을 쓰도록 막는 장치가 없었다.
2. **원본 목록(전체 manifest)이 기본값이다.** `generate-content-manifest.mjs` 는 상태로 거르지 않고 전체를 낸다. 공개 목록은 `src/lib/content.ts getManifest()` 가 만든다. scripts 쪽 소비자는 manifest JSON 을 직접 읽으므로 거르는 일을 잊으면 전체가 그대로 나온다.
3. **필터 종류가 하나가 아니다.** archived(보관), draft(초안), reports·journal(지식이 아닌 폴더) — 소비자마다 필요한 조합이 다르고, 그 조합을 적어 둔 곳이 없다.

## 해결

- 화면: 모든 화면 소비자가 `getManifest()` 를 거친다 (1850 대조로 확인).
- scripts: `isArchived(entry)` / `isArchivedStatus(status)` (`scripts/lib/entry-status.mjs`) 만 쓴다. 지식 카테고리는 `KNOWLEDGE_CATEGORIES` (`scripts/lib/categories.mjs`) 만 쓴다.
- cycle 1868: 직접 비교 5곳을 공용 함수로 교체 (출력 동일 확인) + 가드 테스트 추가.

```js
// Before
if (data.status === "archived") return null;
// After
import { isArchivedStatus } from "./lib/entry-status.mjs";
if (isArchivedStatus(data.status)) return null;
```

## 사전 탐지 방법

- `scripts/__tests__/entry-status.test.mjs` "단일 정의 가드" — scripts 안에서 `status === "archived"` 류 직접 비교가 나오면 실패한다 (entry-status.mjs 자신과 테스트 제외).
- 새 소비자를 만들거나 대조할 때: 같은 집계를 `getManifest()` 기준으로 한 번 더 세서 숫자를 비교한다. 1835~1846 은 전부 이 방법(실물 대조)으로 찾았다.

## 체크리스트

- [ ] content/manifest 를 읽는 새 코드가 보관 글을 어떻게 다루는지 정했는가 (`isArchived`)
- [ ] 초안(draft) 이 보여야 하는 곳인가, 빠져야 하는 곳인가 — NODE_ENV 로 갈라지지 않는가
- [ ] reports·journal 을 지식 글로 세지 않는가 (`KNOWLEDGE_CATEGORIES`)
- [ ] 화면 숫자와 스크립트 숫자가 같은 기준인가

## 관련

- 메모리: `feedback_question_own_defaults.md` (원본 목록이 기본값이 되는 상속 문제)
- 다른 solution: `docs/solutions/mdx/2026-12-17-mermaid-regex-validator-missed-broken-diagrams.md` (검사가 실제 소비자와 다른 기준을 씀)
- 원본: SKILL "성공 표시 실물 대조" 절차 (cycle 1751~)
