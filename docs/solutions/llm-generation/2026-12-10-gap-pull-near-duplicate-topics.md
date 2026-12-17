# [llm-generation] gap-pull 근사 중복 주제 반복 생성 — 생성기가 기존 entry 를 안 봄

**날짜**: 2026-12-10 (cycle 1635)
**발생 파일**: `scripts/generate-lesson.mjs` (`auto` = daily gap-pull, `.github/workflows/daily-ingest-geeknews.yml` Step 2)
**관련 커밋**: cycle 1635 curate — `scripts/lib/entry-dedup.mjs` 신설 + 생성 차단 + lint 가드 + 중복 4건 archived
**재발 여부**: 재발 — archived 42건 중 22건이 gap-pull 중복 (cycle 1583 등 수동 통합 반복). 정확 slug 충돌 3건 (2186 / fagy / 6ofd), 2026-12-08 → 12-09 하루 만에 같은 주제 2쌍 재생성.

## 문제

- `content/agents/multi-agent-state-synchronization-conflict-resolution-6ofd.mdx` (12-09) — 전날 생성된 `...-conflict-resolution` 과 slug 완전 동일. 생성기가 `-6ofd` 랜덤 접미사를 붙여 그대로 저장. 새 entry 의 connections 에 원본이 들어 있을 정도로 "알고도" 중복.
- `data-engineering/llm-finetuning-high-quality-dataset-refinement-pipeline` (12-09) vs `...-refinement` (12-08) — 꼬리 단어 1개 차이, 아무 검사 없이 통과.
- agents/ 에 "multi-agent collaboration (and) coordination design/patterns/strategies" 변주 10개 가까이 누적 — lint 근사 중복 48쌍 (Jaccard ≥ 0.8).

## 원인

1. **주제 선정 프롬프트에 기존 entry 목록 없음** — `pickGapTopicsByGemini` 는 카테고리별 count/gapScore 만 받는다. gapScore 가 높은 카테고리 (agents 등) 는 매일 같은 갭으로 보이고, LLM 은 그 카테고리의 "가장 뻔한 주제" 를 매번 다시 고른다.
2. **slug 충돌을 중복 신호가 아니라 이름 충돌로 처리** — `existingSlugs.includes(...)` 시 `-xxxx` 접미사로 회피. 갭 충전 경로에서 정확 충돌 = 100% 같은 주제인데 저장까지 진행.
3. **사후 탐지 장치 없음** — lint 는 orphan/stale/구조만 본다. 중복은 사람이 우연히 볼 때만 (cycle 1583, 1635) 수동 archived.

scout-idea 이슈 쪽에서 같은 구조 ("생성기가 자기 출력 백로그를 안 봄") 가 cycle 1627 에 `scout-dedup.mjs` 로 해소됐는데, entry 생성 경로는 그대로 남아 있었다.

## 해결

- `scripts/lib/entry-dedup.mjs` — slug 의미 토큰 (카테고리·충돌 접미사·범용어 제거) Jaccard. 임계 0.8 (실측: 1.0 = 35쌍 전부 어순 변주, 0.8~0.9 = 꼬리 단어 1개 차이, 0.7 이하부터 다른 하위 주제 섞임).
- `pickGapTopicsByGemini(coverage, entries)` — 카테고리별 최신 80개 제목을 프롬프트에 넣고 "어순·동의어 변주도 중복" 명시 (1차 방어, Gemini 호출 전).
- `generateCustomEntry` — `source === "gap-pull"` 이면 active entry 와 근사 중복 시 저장하지 않고 `{ skipped: true }` 반환. `auto` 는 skip 을 실패로 세지 않음 (`skipped_duplicates` output) → E6 실패 이슈 오발화 없음. scout/manual 은 기존 동작 유지.
- `lint-content.mjs` — `Near-Duplicate` 섹션 (경고, strict 미포함) — 누적분 가시화. 통합 후보 = 한쪽 `status: archived` + description 에 "(중복 — X 로 통합)".
- 데이터: 4건 archived (6ofd / fagy / 2186 / -pipeline). 48쌍 → 40쌍.

## 사전 탐지 방법

```bash
pnpm run lint:wiki | grep -A50 "Near-Duplicate ("     # 근사 중복 쌍 목록
find content -name '*.mdx' | grep -E -- '-[a-z0-9]{4}\.mdx$'   # 충돌 접미사 entry (원본 존재 여부 확인)
```

daily ingest 로그의 `⏭️  근사 중복 skip:` 줄 = 차단 작동 증거. skip 이 매일 2/2 면 프롬프트 1차 방어가 안 먹는 것 → 갭 카테고리 선정 자체 (coverage-analyzer gapScore) 재검토 신호.

## 교훈

- **생성기는 자기 출력을 입력으로 받아야 한다** — scout-dedup (cycle 1627) 과 같은 패턴의 두 번째 사례. 자동 생성 경로를 새로 만들 때 "기존 산출물 목록이 프롬프트에 들어가는가" 를 체크리스트로.
- **충돌 회피 접미사는 중복을 숨긴다** — 이름 충돌을 기계적으로 비켜가면 의미 중복 신호가 사라진다. 갭 충전처럼 "새로움" 이 목적인 경로에서는 충돌 = 중단.

## 재발 (2026-12-14, cycle 1657) — 차단기가 정확 충돌을 건너뜀

- 증상: 차단 도입 다음 날부터 `-li7y` (12-11) / `-h7hc` (12-13) / `-w9o7` (12-14) — 전부 `source: gap-pull`, 기존 slug 와 **완전 동일** + 접미사. lint Near-Duplicate 4쌍.
- 원인: `findNearDuplicateSlug` 가 `other === slug` 를 "자기 자신" 으로 보고 `continue`. 호출측 slug 는 저장 전 후보라 목록 안의 같은 slug 는 기존 entry 인데, 정작 문서가 지목한 주 유입로 (정확 충돌) 만 통과. 테스트 `자기 자신은 중복으로 안 셈` 이 버그를 고정하고 있었음. 근사 변주 (점수 1.0, 어순만 다름) 는 잘 잡혀서 "작동 중" 으로 보였음.
- 해결: 정확 일치도 score 1 중복으로 판정, 테스트 반전. 3건 archived + `--fix-archived-links` (교체 12 / 제거 6) → Near-Duplicate 0쌍.
- 교훈: **차단 로직 테스트는 사고를 일으킨 실 입력 그대로 1건 넣는다** — 이번 사고 입력 (`...-conflict-resolution` 정확 충돌) 이 테스트에 있었다면 첫날 잡혔다. "자기 자신 제외" 같은 lint 용 관례를 생성 경로 함수에 그대로 쓰면 의미가 뒤집힌다.

## 재발 위험 (2026-12-18, cycle 1765) — 통합할수록 차단이 약해짐

- 증상: 아직 사고는 아님. cycle 1756~1764 가 중복 글을 묶음째 한 편으로 합쳤는데 (15편 → 1편 등), 같은 글이 다시 생성됐을 때 막히는지 재현해 보니 계획·의사결정 묶음 17편 중 3편, 도구 사용 묶음 15편 중 3편만 막혔다.
- 원인: 차단의 비교 대상이 활성 글뿐. 통합하면 비교할 글이 15개에서 1개로 줄고, 남는 글은 새로 쓴 글이라 원래 글들과 말이 다르다. 정리 결과가 생성기로 돌아가지 않아 정리한 자리에 같은 글이 다시 쌓일 수 있었다.
- 해결: `duplicatePool` (`scripts/lib/archived-links.mjs`) — 통합 표기가 있는 보관 글도 slug·본문 차단의 비교 대상에 넣음. 통합된 gap-pull 글 172편 중 차단 131 → 162편. 로그에는 보관 글과 통합된 활성 글을 함께 표시.
- 실제 생성 확인 (Gemini, 임시 복사본): 계획·의사결정 주제 2건은 둘 다 통합된 보관 글과의 slug 비교로 차단. "도구 사용 효율" 주제 1건은 통과 — 본문 최근접 0.198, 통합된 글과는 0.12~0.14. 요즘 생성되는 글은 예전 글과 문장이 달라 본문 비교는 위 재현 수치보다 덜 막을 수 있다.
- 같이 고친 것: 생성 글의 python f-string 에서 `{name}` 이 `(name)` 으로 바뀌는 실수를 저장 전에 자동 복구 (`restoreFStringPlaceholders`). 오류를 알려 줘도 재시도 3회를 모두 쓰고 글이 버려지는 것을 1회 확인했다.
- 남은 한계: 도구 사용 묶음은 15편 중 8편만 막힌다 (서로의 유사도가 낮음, `findTopicClusters` 주석). 본문 유사도 기준으로는 더 못 잡는다.
- 교훈: **정리로 데이터를 없애면 그 데이터를 기준으로 삼던 차단도 같이 약해진다.** 지운 이유(중복)를 차단의 입력으로 남겨야 한다.
