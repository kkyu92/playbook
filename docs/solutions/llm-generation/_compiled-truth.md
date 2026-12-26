# [llm-generation] Compiled Truth

## 종합 (10건, 최종 갱신 2026-12-20)

- **재발 횟수**: 카테고리 내 8건 (2026-04 4건 + 2026-12 생성기 품질 4건). 승격 임계 재충족 → **공통 lib (`llm-gen-validate.mjs`) 추출 완료** (Issue #41).
- **현재 최선 해결책**:
  - Layer 0 — 모델/키 구성: `gemini-client.mjs` 단일 모델 (`gemini-2.5-flash`) + 다중 계정 key rotation.
  - Layer 1 — **`scripts/lib/llm-gen-validate.mjs` `generateWithValidation` 공용 retry 루프** (basePrompt + generate + validators[] + autoFixers[] + maxAttempts). 구체적 에러 주입 재생성. `generate-lesson.mjs` 가 첫 사용처, 이후 새 생성 경로가 상속 (`auto-cross-update-shadow` 는 2026-12-14 폐기).
  - Layer 2 — `scripts/lib/mermaid-fix.mjs` auto-fix (노드 라벨 괄호 + subgraph 공백 → quoted + invalid id + bracket label → normalize). 위 lib 의 autoFixer plugin 중 하나.
  - Layer 3 — `validate-content.mjs` 프리빌드 fail-loud (workflow exit 1)
- **코드 게이트 승격**: ✅ 완료 — `mdx-validate.mjs` + `mermaid-fix.mjs` + `gemini-client.mjs` + **`llm-gen-validate.mjs` (공용 validation 루프)** 4단 분리.
- **마지막 발생**: 2026-04-26

### 주요 교훈 요약

| # | 문제 | 핵심 해결 | 반복? |
|---|------|-----------|-------|
| 1 | LLM 출력이 prompt constraint 위반 (MDX {중괄호}) → broken 콘텐츠 PR 까지 진출 | post-gen validation 루프 + 구체적 에러 재주입 재생성 | 단발 (첫 인지) |
| 2 | Mermaid subgraph 공백 bare id (3회째) → prompt constraint + detect-only validation 모두 통과 실패 | mermaid-fix.mjs 에 auto-fix #2 추가 (detect → fix 승격) | 3회 재발 → auto-fix 승격 |
| 3 | 신규 Google 계정 키에서 legacy 모델만 `limit: 0` — 오진단 "자격 없음" | listModels + cross-model test 로 모델별 quota 차이 확정, MODELS 단일 최신 모델 통일 | 1회 (외부 의존 정책 변경) |
| 4 | Mermaid subgraph **invalid id + bracket label** (5회째) — `subgraph Foo & Bar ["Label"]` 형식. AUTO-FIX #2 의 `\w+` 매치 regex 가 invalid id 를 `id [label]` form 으로 인식 못 함 | mermaid-fix.mjs AUTO-FIX #2b: id normalize (`foo_bar`) + label 결합 (`"Foo & Bar — Label"`) | 4회 prompt 무시 + auto-fix #2 한계 → 5회 fix 확장 |

### 메타 패턴

- **LLM output 은 "에이전트" 가 아니라 "외부 입력"** — validation 은 필수, prompt 는 기대치 설정일 뿐.
- **재생성 시 구체적 에러 주입 필수** — "다시 해줘" 는 같은 실수 재생산. 실제 에러 메시지 + 라인 번호를 prompt 에 포함해야 수정 유도.
- **fail-loud > silent broken** — validation 실패 시 workflow 자체 실패시켜 Issue 가 broken 상태로 닫히지 않게 해야 사용자 재시도 가능.
- **detect-only → auto-fix 승격 임계: 3회 재발** — 같은 실수가 3회 LLM 재생성을 통과하면 prompt 로 막을 수 없음 입증. lib level auto-fix 로 내려야 함 (건 #2).
- **후행 fix 의 누적 비용** — auto-fix 추가 후에도 LLM 이 변형된 invalid 패턴 (#4) 을 또 만들어냄. `mermaid-fix.mjs` 가 #2 → #2b 로 두꺼워지는 중. **6회+ 재발 시** 후행 fix 의 누적 비용 vs prompt 재설계 (mermaid 출력 안 시키기 / 제한적 chart 만 허용) 의 비용 비교 필요.
- **코드가 든 긴 글은 JSON 문자열로 받지 않는다** — 이스케이프 안 된 `"` 하나가 본문을 닫고 STOP 으로 끝난다. 메타만 JSON, 본문은 구분선 사이 원문 (`entry-response.mjs`, 건 #9).
- **환각 차단은 토큰 종류가 아니라 원인 단위로** — CVE 만 막자 3사이클 뒤 버전명·수치로 재발 (건 #7). 차단 추가 시 같은 원인의 형제 형태를 함께 검토하고, 검사 범위는 오탐 실측으로 정한다.
- **외부 API quota 는 시간축 정책** — 같은 에러 메시지가 시기마다 다른 의미. "자격 없음" 같은 최종 결론 전에 **cross-test (read-only API + 다른 모델)** 로 범위 좁히기 (건 #3).
- **신규 vs 기존 계정 이중 정책 존재** — 기존 키만 테스트 → "작동" 결론이 신규 키 보장 안 함. Multi-account rotation 설계 시 **각 키에 대해 개별 smoke test** 필요 (건 #3).
- **ai-study 대비 우리 앞선 부분** — ai-study 의 generate-lesson.mjs 는 아직 post-gen validation 없음 (prompt constraint + 수동 /validate-mdx command). 우리 자동 루프가 한 단계 상향.

### 승격 검토 (4건 누적, 갱신 2026-04-28)

- ✅ **`/gemini-smoke-test`** 슬래시 커맨드 — `.claude/commands/gemini-smoke-test.md` 완료
- ✅ **Cross-key daily health check cron** — `.github/workflows/gemini-key-health.yml` 완료 (Cloudflare worker 이관 — T9, 2026-04-28)
- ✅ **공통 LLM 파이프라인 validation lib** (`scripts/lib/llm-gen-validate.mjs`) — 완료 (Issue #41, 2026-04-28). `generateWithValidation({ basePrompt, generate, validators, autoFixers, maxAttempts })` 인터페이스. `generate-lesson.mjs` 마이그레이션 완료 (60줄 → 35줄, retry 루프 → plugin 구조). mermaid-fix 는 autoFixer plugin 으로 정리. 새 생성 경로도 같은 인터페이스로 상속 (`auto-cross-update-shadow.yml` 은 2026-12-14 폐기 — Push 정책 후 7개월 0회 실행).

## 개별 솔루션 목록

1. [2026-04-20 post-gen-validation-loop](2026-04-20-post-gen-validation-loop.md) — generate-lesson.mjs 에 validation 루프 + 재생성 패턴 정착
2. [2026-04-23 mermaid-subgraph-space-autofix](2026-04-23-mermaid-subgraph-space-autofix.md) — mermaid-fix.mjs 에 subgraph 공백 auto-quote 추가 (detect-only → auto-fix 승격)
3. [2026-04-23 model-tier-quota-per-account](2026-04-23-model-tier-quota-per-account.md) — 신규 계정 legacy 모델 free tier quota 0. listModels + cross-model 진단 체크리스트, MODELS 단일 모델 통일
4. [2026-04-26 mermaid-subgraph-invalid-id-bracket-label](2026-04-26-mermaid-subgraph-invalid-id-bracket-label.md) — invalid id (공백/특수문자) + bracket label 형식 5회째 재발 → AUTO-FIX #2b 추가 (id normalize + label 결합)
5. [2026-05-19 agent-seed-connection-path-doubling](2026-05-19-agent-seed-connection-path-doubling.md) — agent 일괄 생성 entry 의 connections 가 `category/category/slug` 로 중복 (orphan 80건). 게이트: lint Orphan 탐지 + `lint:wiki --fix-orphans` 가 basename 으로 자동 교정 (2026-12-14 반영)
6. [2026-12-10 gap-pull-near-duplicate-topics](2026-12-10-gap-pull-near-duplicate-topics.md) — gap-pull 이 기존 entry 를 안 보고 같은 주제 반복 생성 (archived 22건). 프롬프트에 기존 제목 + slug Jaccard 0.8 생성 차단 + lint Near-Duplicate 가드. 통합된 보관 글도 비교 대상에 포함 (cycle 1765 — 통합할수록 차단이 약해지던 문제)
7. [2026-12-10 collapsed-body-nested-heading](2026-12-10-collapsed-body-nested-heading.md) — LLM 본문 줄바꿈 소실 + 중첩 헤딩 (cycle 1632)
8. [2026-12-10 unsourced-identifiers-claims](2026-12-10-unsourced-identifiers-claims.md) — 원문에 없는 CVE/GHSA (1647) → 버전명·퍼센트·달러 (1650) 2회 재발. `unsourced-identifiers.mjs` 로 원문 대조 후 재생성. 첫 수정이 증상 형태 1개만 막아 형제 형태가 재발한 사례
9. [2026-12-14 truncated-body-unclosed-fence](2026-12-14-truncated-body-unclosed-fence.md) — 열린 코드 펜스로 끝난 잘린 본문 77건 (MDX 컴파일 통과). finishReason 검사 + 펜스 균형 validator + lint. 같은 계열 (구조 결함 표면 통과) 3번째. 잘리는 원인은 JSON 문자열 안의 코드 따옴표 — 본문을 JSON 밖에서 받도록 수정 (cycle 1766)
10. [2026-12-20 example-does-not-exercise-topic](2026-12-20-example-does-not-exercise-topic.md) — 문법·패키지·MDX 다 통과했지만 실행하면 주제의 동작이 안 일어나는 예제 (1804·1808·1809 curate 에서 3회). `example-run.mjs` 가 python 예제를 실행해 바로 뒤 출력 블록과 대조. 정적 검사 다음 층 = 실행 대조
11. [2026-12-26 unverifiable-output-block](2026-12-26-unverifiable-output-block.md) — 실행 대조가 건너뛴 외부 패키지 예제(PySpark)에 지어낸 출력 블록 (1914·1915 2회). 건너뜀 = 검증 없는 통과 → 출력 블록이 붙어 있으면 재생성. 10번 실행 대조 층의 빈틈
12. [2026-12-26 mermaid-node-id-space-before-shape](2026-12-26-mermaid-node-id-space-before-shape.md) — 노드 id 와 모양 괄호 사이 공백 (`AgentHarness ["..."]`) 이 재시도 3회 내내 반복돼 scout 글이 버려짐 (cycle 1924). 생성 Mermaid 계열 4번째 — 프롬프트보다 auto-fix 가 확실하다는 04-23 결론을 다시 확인, mermaid-fix.mjs 에 규칙 추가

## 향후 확장 예정

- ~~`auto-cross-update-shadow.yml` (A2 Phase 0~2) 가 연결 제안 생성 시 같은 validation 패턴 적용 필요~~ — 2026-12-14 폐기 (관찰 실험이 Phase 1 로 못 넘어가고 PR 트리거 소멸로 7개월 0회)
- 새 LLM 파이프라인 (auto-PR, auto-summarize 등) 은 `mdx-validate.mjs` + 유사 retry 패턴 상속 — 공통 lib 승격 (위 3건 누적 임계 도달)
