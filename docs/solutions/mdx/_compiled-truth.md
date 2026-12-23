# [mdx] Compiled Truth

## 종합 (5건, 최종 갱신 2026-12-24)

- **재발 횟수**: 5건 (cycle 1881 frontmatter escape 추가 — 1797 auto-ingest 에 이은 2회째)
- **현재 최선 해결책**: `scripts/lib/mdx-validate.mjs` — post-gen validation (detectJsxTraps + MDX compile) + `scripts/generate-lesson.mjs` 의 3회 재생성 루프.
- **코드 게이트 승격**: ✅ 완료 — validation 은 `validate-content.mjs` prebuild 에서 돌고, 생성 시점에도 `generate-lesson.mjs` 안에서 같은 라이브러리 돈다.
- **Mermaid 게이트**: `scripts/lib/mermaid-parse.mjs` — 화면과 같은 파서로 합격 판정 (cycle 1747). `mermaid-fix.mjs` 정규식은 자동 보정용
- **코드 예제 게이트**: `scripts/lib/code-syntax.mjs` — python·json·js/ts 실제 파서, 생성기 + vitest (cycle 1750)
- **frontmatter 값 넣기**: 외부 문자열은 `JSON.stringify` 로 (YAML 큰따옴표 스칼라와 호환). 검사는 깨진 파일 이름을 대고 계속 진행 (cycle 1881)
- **마지막 발생**: 2026-12-24 (cycle 1881 — new-entry 가 제목 `"` 를 그대로 넣어 validate·lint 전체가 이름 없이 멈춤)

### 주요 교훈 요약

| # | 문제 | 핵심 해결 | 반복? |
|---|------|-----------|-------|
| 1 | LLM 생성 MDX 에 `{한글 중괄호}` → JSX expression 파싱 실패 | `mdx-validate.mjs` 로 생성 직후 감지 + Gemini 재호출 | 단발 (이번) |
| 2 | 테이블 셀 버전 범위 `<8.21.0` / `<=8.0.15` → JSX 여는 태그 파싱 오류 | backtick으로 감싸기 `` `<8.21.0` `` | 2개 파일 동시 (cycle 1238) |
| 3 | 정규식 Mermaid 검증기가 마름모 라벨 괄호 등을 못 봐 725개 중 142개가 깨진 채 "정상" 판정 | 실제 `mermaid` 파서를 validate·생성기에 연결 | 142개 블록 (cycle 1747) |
| 4 | 코드 펜스 안을 파싱하지 않아 깨진 예제 통과 + 중괄호 규칙이 코드에도 적용됨 | 언어별 파서 검사 + 프롬프트 예외 | 42건 (cycle 1750) |
| 5 | frontmatter 에 제목 `"` 를 escape 없이 보간 → YAML 파싱 실패, 검사 전체가 파일 이름 없이 멈춤 | `JSON.stringify` + gray-matter 왕복 테스트 + 검사가 파일 단위로 실패 | 2회 (cycle 1797 auto-ingest, 1881 new-entry) |

### 메타 패턴

1. **LLM prompt constraint 는 충분조건 아님** — 프롬프트에 "중괄호 금지" 명시해도 Gemini 가 무시. **post-generation validation 없이는 broken 콘텐츠가 PR 까지 감**.
2. **ai-study 선례**: 같은 버그를 우리보다 12일 먼저 맞고 docs/solutions/ 에 개별 기록 + `/validate-mdx` 수동 command 승격. 우리는 같은 자리에서 **자동 재생성 루프** 로 접근 = 원본보다 한 단계 상향.
3. **수동 작성 MDX 도 위험**: solution #2 는 사람이 직접 작성한 테이블 셀에서 발생. LLM 생성 콘텐츠 뿐 아니라 사람이 작성한 MDX 도 `<N` 패턴에 취약.
4. **합격 판정은 실제 소비자에게**: MDX 는 컴파일러로, Mermaid 는 파서로 확인한다. 정규식은 아는 형태만 잡으므로 "통과" 가 "그려진다" 를 뜻하지 않는다 (#3). 펜스 안 코드도 같다 (#4).

## 개별 솔루션 목록

1. [2026-04-20 llm-curly-brace-jsx-trap](2026-04-20-llm-curly-brace-jsx-trap.md) — PR #13 실패 + root cause fix (d4f2c0f)
2. [2026-06-29 comparison-operator-jsx-tag-trap](2026-06-29-comparison-operator-jsx-tag-trap.md) — 버전 범위 `<N` / `<=N` JSX 파싱 함정 (cycle 1238, 2 files blocked)
3. [2026-12-17 mermaid-regex-validator-missed-broken-diagrams](2026-12-17-mermaid-regex-validator-missed-broken-diagrams.md) — 정규식 검증기 사각지대로 다이어그램 142개 미표시 (cycle 1747)
4. [2026-12-17 code-examples-never-parsed](2026-12-17-code-examples-never-parsed.md) — 코드 예제 42건 문법 오류 (cycle 1750)
5. [2026-12-24 frontmatter-unescaped-quote](2026-12-24-frontmatter-unescaped-quote.md) — new-entry 제목 따옴표로 YAML 깨짐 + 검사 전체 정지 (cycle 1881)

## 향후 누적 예상 (→ solution #3 threshold)

`<N`, `<=N`, `>=N` 패턴은 보안 취약점 테이블, npm 버전 비교 등에서 반복 가능. validate-content.mjs 가 경고 감지하므로 CI gate 차단되지만, 작성 시점에 사전 방지 가이드 필요 (solution #3 threshold → pre-commit hook 또는 linter rule 승격 검토).
