# [ci-github-actions] auto-connections 가 auto-ingest 에서 한 번도 동작하지 않음 — 할 일을 못 해도 exit 0

**날짜**: 2026-12-17 (cycle 1754)
**발생 파일**: `scripts/auto-connections.mjs`, `.github/workflows/auto-ingest.yml`
**재발 여부**: "성공으로 표시되지만 실물은 비어 있음" 계열. 같은 디렉토리 [2026-12-15](2026-12-15-notify-workers-label-create-error-swallowed.md), [2026-12-16](2026-12-16-audit-step-or-true-hid-critical-advisories.md), [mdx 2026-12-17](../mdx/2026-12-17-mermaid-regex-validator-missed-broken-diagrams.md) 와 같다.

## 문제

자동 수집 저널에 관련 글을 붙이려고 넣은 단계(2026-05-12, `b3734717`)인데, 저널 51편의 `connections` 가 워크플로 기본값인 `journal-000-bootstrap` 하나뿐이었다. 워크플로는 계속 success 였다.

## 원인

서로 독립인 결함 3개가 겹쳐 있었다. 하나만 고쳤다면 다음 것에 막혔을 것이다.

1. 러너에 `public/embeddings.json` 이 없다 (gitignore 대상이고, 이 워크플로는 만들지도 받지도 않는다). 스크립트는 "skip" 을 찍고 exit 0.
2. 인덱스의 slug 는 `category/name` 인데 스크립트가 카테고리를 또 붙였다. 동작했다면 `journal/journal/...` 같은 없는 글을 가리켰다.
3. `connections: []` 일 때만 치환하는데 워크플로는 기본값을 미리 채운다. 치환이 안 돼도 "생성" 이라고 출력했다.

스크립트에 테스트가 없었고, 실패 경로가 전부 exit 0 이라 워크플로의 `|| echo` 경고도 나올 수 없었다.

## 해결

- 인덱스와 모델이 필요 없는 키워드 (BM25) 검색으로 교체. 선택 로직은 `scripts/lib/pick-connections.mjs`
- 기존 값과 합집합. 새 글만 고치고 역방향은 쓰지 않는다 (위키 화면이 들어오는 연결을 직접 계산하고, 기존 글을 고치는 자동 PR 은 cycle 1626 에서 41건이 충돌로 밀렸다)
- 못 하면 exit 1, 워크플로는 `::warning::` 으로 표시
- 쓰이지 않게 된 모델 캐시 단계 제거
- 저널 51편에 다시 실행해 47편에 연결 추가 (4편은 기준을 넘는 글이 없음)

## 예방

`scripts/__tests__/auto-connections.test.mjs` 가 **워크플로가 만드는 것과 같은 모양의 저널**로 스크립트를 통째로 실행하고 파일에 남은 결과를 확인한다. 결함 3개 모두 이 방식이면 첫 실행에서 드러난다.

## 남은 불확실성

연결 기준 0.3 은 저널 7편을 눈으로 보고 정한 값이다. 기준 근처(0.30~0.35)에는 낱말만 겹친 연결이 섞인다. CI 에서의 실제 동작은 push 뒤 첫 worker-lesson 에서 확인해야 한다.
