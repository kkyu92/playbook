# /lint — 위키 일관성 및 품질 검사

## 사용법

```
/lint              # 결정론적 검사 + Claude 의미 판단
/lint --fix        # 자동 수정 (manifest 재생성, INDEX 동기화)
```

스크립트 단독: `pnpm run lint:wiki` (요약) / `pnpm run lint:wiki --full` (Stale·JIT Unused 전체 목록).

## 두 단계

### Step 1 — 결정론적 검사 (스크립트)

`pnpm lint:wiki` (= `node scripts/lint-content.mjs`) 가 다음 항목 검사:

| 항목 | 기준 | 출력 |
|---|---|---|
| Orphan Links | connections 의 target 이 실제 entry 아님 | `from → to` |
| Isolated Nodes | connections 가 빈 배열 | slug 목록 |
| Stale | confidence < 3 + 30일+ 경과 | 카테고리별 건수 + 오래된 순 상위 15 (`--full` 이면 전체) |
| JIT Unused | 검색 hit 0 + 30일+ 경과 | 위와 같은 형식 |
| Long In-Progress | status: in-progress + 30일+ | `slug — N일 전` |
| Pattern Candidates | journal 시리즈 내 동일 태그 3회+ | `'태그' → Journal N건. Wiki 승격?` |

각 항목 0건이면 ✓, 1건+ 이면 ⚠ (또는 💡 for patterns).

**Exit code 항상 0** — 정보성 보고. 하드 검증 (빌드 실패 트리거) 은 `generate-content-manifest.mjs` 가 담당 (frontmatter / category / workers 이름 / dangling connections).

### Step 2 — Claude 의미 판단 (스크립트 후 추가)

스크립트 결과 받은 후 Claude 가 다음 항목 추가 분석:

1. **중복 감지**: 후보 탐색은 스크립트가 한다 — `Near-Duplicate` (slug Jaccard, 같은 카테고리) + `Semantic Dup` (본문 TF-IDF 상호 최근접, 카테고리 무관, 통합 가능성순 상위 15쌍 안팎 — `[주제 N · k쌍]` 은 서로 닮은 쌍들을 모은 묶음이라 통째로 출력). Claude 는 상위 쌍 본문만 비교해 판정 (주제 묶음은 쌍별이 아니라 묶음 전체를 한 번에 — 엔트리 여럿을 하나로 모을 수 있는지 먼저): 같은 주제면 내용 이식 후 한쪽 archived + `--fix-archived-links`, 다른 주제면 `data/near-dup-reviewed.json` `distinct` 에 reason·cycle 과 함께 추가 (다음 lint 부터 안 뜸). 대기열을 처음부터 손으로 뒤지지 말 것 (cycle 1675). 진척은 요약 줄의 `남은 일: 미판정 N쌍` 으로 본다 — 대기열 쌍 수는 판정할 때마다 다음 이웃이 올라와 제자리다 (cycle 1724)
   - **여러 편 중복은 `Topic Clusters` 에서 시작** (cycle 1761): 쌍 점수가 낮아 위 대기열에 안 뜨는 묶음이다. 같은 글 15편이 2쌍으로만 보인 적이 있다. 묶음 하나를 골라 본문을 읽고, 빠진 글은 connections·제목으로 더 찾아 한 편으로 합친다
2. **Pattern → Wiki 승격 결정**: Step 1 의 pattern candidate 가 진짜 wiki entry 가치 있는가? journal 4회 등장이 우연일 수도 있음 — 의미 검토 후 승격 권장 / 보류
3. **Isolated 노드 연결 제안**: 고립된 entry 의 본문 읽고 기존 entry 와 의미 매핑 후 connections 추가 제안
4. **Stale entry 처리 권장**: 보강 / 아카이브 / status 변경 중 어느 게 적절한가

이 4개는 deterministic 으로 안 풀림 — Claude 가 본문 읽고 판단.

## --fix 모드 (자동 수정)

자동 수정 가능한 것만:
- INDEX.md 와 실제 content 비교 후 동기화 → `node scripts/generate-content-manifest.mjs`
- frontmatter 기본값 채우기 (예: confidence 미지정 → 1) → manifest gen 이 처리

수동 수정만 가능 (Claude 판단 필요):
- Orphan target 이 미작성 entry 면 → 작성? 또는 connections 에서 제거?
- Isolated 의 connections 후보는? → Claude 가 본문 읽고 결정

## 운영 권장

- **매주 월** (weekly-triage 와 같은 주기): `/lint` 실행 → 리포트 검토
- **새 entry 작성 후**: 자동으로 `/ingest` 가 cross-update 까지 처리. `/lint` 별도 호출 불필요
- **wiki 30+ entries 도달 시**: pattern candidate 빈도 ↑ → 승격 의사결정 자주 발생

## 관련

- `scripts/lint-content.mjs` — Step 1 결정론적 검사
- `scripts/generate-content-manifest.mjs` — frontmatter / workers / orphan 하드 검증 + INDEX 자동 동기화
- `scripts/validate-content.mjs` — MDX JSX / Mermaid syntax 검증 (별 concern)
- `.claude/commands/ingest.md` — 새 entry 추가 시 자동 cross-update
- `CLAUDE.md` "운영 루프" — 매주 lint 권장
