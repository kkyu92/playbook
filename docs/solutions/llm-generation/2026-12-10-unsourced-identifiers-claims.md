# [llm-generation] 생성 entry 가 원문에 없는 식별자·버전명·수치를 지어냄

**날짜**: 2026-12-10 (cycle 1653 기록)
**발생 파일**: `scripts/generate-lesson.mjs` (`generateCustomEntry` — daily gap-pull + `scripts/scout-geeknews.mjs` scout entry 공통 경로)
**관련 커밋**: `60ab6fe8` (cycle 1647, CVE/GHSA), `689eed1b` (cycle 1650, 버전명·퍼센트·달러), 발견 계기 `d740598b` (cycle 1649 archive 14건)
**재발 여부**: 2회 재발 — 같은 근본 원인 (원문에 없는 "확인 가능해 보이는 사실" 생성), 형태만 달라짐

## 문제

1. **cycle 1646** — scout entry `cve-2026-111943-*` 가 공개 DB 에 없는 CVE 번호를 제목·본문 핵심에 박은 채 생성. 원문 기사에도 없던 번호. 출처 링크도 없어 사실 확인 불가 → archived.
2. **cycle 1649** — 무덤 후보 14건 검토 중 다수가 `"Claude Fable 5.2 & Mythos 5.2 … 출력 속도를 최대 30% 향상"` 류. 확인 안 되는 모델 버전명·퍼센트 수치가 제목·설명의 핵심이 된 entry. cycle 1647 은 CVE/GHSA 만 막아서 이 형태는 그대로 통과.

## 원인

- 생성 프롬프트에 "원문 사실만 써라" 류 지시가 있어도, 모델은 **구체적일수록 그럴듯해 보이는 토큰** (식별자, 버전 번호, 퍼센트) 을 채워 넣는다. 일반 문장의 환각보다 눈에 잘 띄지 않고, 검증 비용이 크다 (외부 DB 조회 필요).
- 첫 수정이 **증상 1개 형태 (CVE/GHSA) 만** 막았다. 같은 원인의 다른 형태 (버전명·수치) 는 3사이클 뒤 curate 에서 다시 발견됨. 즉 "이번에 본 토큰 종류" 가 아니라 "원문 대조 가능한 구체적 주장 전체" 가 검사 단위여야 했다.
- scout entry 에 원문 링크 (`source_url`) 가 없어 사후 사실 확인 경로도 없었다.

## 해결

`scripts/lib/unsourced-identifiers.mjs` — 생성 결과를 생성에 준 원문 (주제 + 참고 컨텍스트) 과 기계적으로 대조:

| 함수 | 검사 대상 | 범위 | 비교 방식 |
|---|---|---|---|
| `findUnsourcedIdentifiers` (1647) | `CVE-YYYY-N`, `GHSA-xxxx-xxxx-xxxx` | 제목 + 설명 + 본문 (코드 블록 제외 — 예제 데이터) | 대문자 정규화 후 `includes` |
| `findUnsourcedClaims` (1650) | 버전 붙은 이름 (`Xxx 5.2`, `Xxx-4`), 퍼센트, 달러 | 제목 + 설명만 (본문은 예시·일반론 수치 오탐 큼) | 공백·하이픈·쉼표·대소문자 무시 |

- `generate-lesson` 의 Gemini validate 에 두 함수 연결 → 검출 시 구체 토큰을 에러로 주입해 재생성 (`llm-gen-validate.mjs` 공용 루프). 끝까지 실패하면 entry 생성 실패 (scout 는 log 후 다음 기사).
- 프롬프트에 "원문에 나온 식별자·수치만" 지시 추가 (기대치 설정 — 차단은 validate 가 담당).
- scout entry frontmatter 에 `source_url` 기록 (schema optional 필드). 기존 428건은 복원 근거가 없어 그대로.

## 사전 탐지 방법

- 새 생성 경로 추가 시: `grep -rln "unsourced-identifiers" scripts/ | grep -v __tests__` — Gemini 로 entry 본문을 만드는 스크립트가 목록에 없으면 누락. (2026-12-10 기준 entry 생성은 전부 `generateCustomEntry` 를 거침. `cross-update-shadow.mjs` 는 코멘트만 생성.)
- 기존 콘텐츠 점검: 제목·설명의 `\d+(\.\d+)?\s?%` / 버전명 패턴을 grep 해 scout/gap-pull entry 위주로 표본 확인 (1650 실측: 제목·설명 2266줄 중 퍼센트 36줄, 버전명 약 40건).
- curate 에서 archive 사유가 "확인 불가 사실" 이면 → 이 lib 에 새 토큰 종류를 추가할 신호.

## 체크리스트

- [ ] 환각 차단을 추가할 때 "이번에 본 토큰" 만이 아니라 같은 원인의 **형제 형태** (식별자 → 버전명 → 수치 → 날짜·고유명사) 를 함께 검토했나
- [ ] 검사 범위 (제목/설명/본문) 를 오탐 실측으로 정했나 — 본문 전체 검사는 예제 수치 때문에 재생성 폭주 위험
- [ ] 비교 정규화 (공백·하이픈·대소문자) 가 원문 표기 변형을 흡수하나
- [ ] 생성 entry 에 출처 (`source_url`) 가 남아 사후 확인이 가능한가

## 관련

- 다른 solution: [post-gen-validation-loop](2026-04-20-post-gen-validation-loop.md) (재생성 루프 기반), [gap-pull-near-duplicate-topics](2026-12-10-gap-pull-near-duplicate-topics.md) (같은 생성기의 다른 실패 모드)
- 아직 안 막은 형제 형태: 날짜 (`2026년 N월 출시`), 단독 고유명사 (버전 없는 제품·인물명). 3번째 재발 시 검사 범위 확장 검토.
