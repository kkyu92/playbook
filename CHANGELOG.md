# Changelog

본 허브의 굵직한 변경만 기록. 일별 디테일은 `git log` 또는 `~/.gstack/projects/kkyu92-playbook/` 의 retro / health 히스토리.

형식: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) 기반.

## [0.9.168] — 2026-12-10

### Changed
- wiki: 25th archived-status batch — "agent error recovery / self-correction" family 13건 중 gap-pull boilerplate 변주 9건 `status: archived` (cycle 1630, curate). 전부 confidence 1 / draft / JIT hit 0. 유지 canonical 4건 = ai-agent-self-correction-design-principles (JIT hit 1, in-link 34) / autonomous-agent-error-recovery-resilient-design / ai-agent-robust-tool-error-recovery (in-link 25) / realtime-llm-pipeline-robust-error-recovery-patterns.

### Fixed
- `status: archived` 가 schema enum 에 없던 drift — `src/lib/schema.ts` enum + admin `entry-editor` 타입/옵션 추가 (admin 편집 시 safeParse 거부 방지). SE #400 (cycle 1481) 이 완료 주장했으나 미커밋이던 항목.
- 프로덕션 그래프가 draft 는 숨기고 archived 는 노출하던 비대칭 — `generate-content-manifest.mjs` 필터가 archived 도 제외 (prod node 325 → 294 실측).

## [0.9.167] — 2026-12-07

### Changed
- wiki: 24th archived-status batch — "agent long-term memory" 유사 제목 family 15건 중 생성형 boilerplate 변주 8건 `status: archived` (cycle 1624, curate). 전부 confidence 1 / draft / JIT hit 0 / 82~192일 경과. 유지 7건 = JIT hit 보유 3건 (autonomous-agent-long-term-memory-management / long-term-memory-management-systems-ai-agents / autonomous-agent-long-term-memory-reflection-design) + 각도 뚜렷한 4건 (datalog / tool-use-patterns / claude-code ctx / session-gap persistent memory). embeddings 재생성으로 JIT 검색 대상 886 entries (archived 22 제외 필터 정상 동작 실측). validate 908 green / lint orphan 0.

## [0.9.166] — 2026-12-05

### Changed
- wiki: cross-category 중복 9쌍 해소 (cycle 1622, curate). category rebalance (cycle 1276~1278) 가 harness-engineering 등에서 타 카테고리로 이동시킨 entry 들의 구 파일이 commit `91523e81` (ai-review rebase -X ours, 2026-06-29) 에서 rebase-resurrection 으로 부활 — slug 동일 9쌍 전부 부활 copy 를 `status: archived` 처리, canonical = rebalance 목적지 유지. inbound connections/[[links]] 21개 파일 canonical 경로로 rewrite. lint orphan 0 / validate 908 green 유지.
- scripts: embed-content.mjs 에 `status: archived` 엔트리 제외 필터 추가 — 중복/통합 산물이 JIT 검색 결과 오염 방지. embeddings.json 재생성 반영.

## [0.9.165] — 2026-11-07

### Changed
- fix: wiki Orphan Links 291건(94개 파일) 전수 복구 — `scripts/category-rebalance.mjs` 제안으로 entry 를 다른 카테고리로 옮긴 뒤, 그 entry 를 가리키던 다른 entry들의 `connections` 가 옛 카테고리 접두사(대부분 `harness-engineering/`)로 남아 orphan 화 되는 패턴. basename 전체 코퍼스 교차검증 결과 291건 전부 "true dangling 0건, category 불일치 291건" — 유일 매칭(ambiguous 0건)이라 결정론적 자동 교정 가능. Orphan Links 291→0건 (cycle 1607, curate).
- feat: `scripts/lint-content.mjs --fix-orphans` 플래그 추가 — 위 패턴 재발 시 수동 분석 스크립트 재작성 없이 반복 적용 가능. basename 유일 매칭만 교정, 모호/true-dangling 은 skip (리포트만).

## [0.9.164] — 2026-10-20

### Changed
- fix: `scripts/lint-content.mjs` isolated-node 체크가 journal(append-only 로그)/reports(주간 스냅샷) 엔트리를 구조적 그래프 노드로 오판 — 24건(journal 13 + reports/week-* 11) 전부 가짜 isolated 경보였음 (연결 없음이 정상 구조). checkIsolated + checkUnusedEntries 양쪽에 journal/reports 제외 적용 (기존 checkInProgressOldEntries 의 journal 제외 관례 확장). Isolated Nodes 24→0건, JIT Unused 576→551건 (cycle 1590, curate).
- memory: 허브 프로젝트 메모리 인덱스(MEMORY.md)에서 7건 누락 발견(artifact-first-diagnosis / db-column-vs-ts-field / dry-run-apply-dichotomy / infra-direct-execution / long-running-batch-token-refresh / question-own-defaults-diagnosis / verify-handoff-claims) — evidence rot, 인덱스에 추가.

## [0.9.163] — 2026-10-12

### Changed
- fix: `scripts/category-rebalance.mjs` OUTLIER_MARGIN 0.03 → 0.05 복구 (cycle 1584, curate). cycle 1469(issue #3129)가 이미 적용했다고 주장했으나 git blame 상 해당 변경 커밋 자체가 존재한 적 없음 — 별도 reset 사고로 유실 추정. 복구하지 않으면 코퍼스 성장(588→827 entries)에 따라 outlier 노이즈가 선형 증가(385→532건)하는 상태 지속.
- content: `infrastructure/*` 4건 → `frontend-ai/*` 재분류 복구 (react-useoptimistic-optimistic-ui-update-pattern, css-container-queries-component-responsive-design, typescript-satisfies-operator-type-narrowing-without-widening, zod-v4-runtime-schema-validation-nextjs-api) — 동일하게 cycle 1469 가 완료 주장했으나 유실되어 issue #4001 재측정에서 재발견. connections 참조 전체 갱신.
- data: manifest + embeddings 재생성 (907 entries, 995 nodes, 6941 edges, 6053 chunks, embed-content 366.1s).

## [0.9.162] — 2026-10-11

### Changed
- wiki: prompt-engineering/dynamic-prompt-routing-multi-llm-cost-performance archived (cycle 1583, curate). multi-llm-routing-design-patterns-cost-performance 와 동일 주제(요청 특성 기반 동적 LLM 라우팅으로 비용/성능 최적화) — 두 엔트리 모두 gap-pull 생성, status:draft, confidence:1, 이미 서로 connections 상호 참조 중. 본문 구조/내용 거의 동일(요청 분석 → 모델 선택 → 폴백) 확인 후 2026-05-13 작성(connections 15개, 선 통합도 높음) 쪽을 canonical 로 유지, 2026-05-25 작성 쪽 archived. RAG/prompt-injection-defense/multimodal 3개 유사-제목 후보 쌍도 검토했으나 헤더 구조 비교 결과 서로 다른 레이어/각도(시스템 하네스 vs 프롬프트 레벨 등) 다뤄 중복 아님으로 판단, 보존.
- data: public/embeddings.json 재생성 (907 entries, 6053 chunks, embed-content 365.8s) — 위 archived 반영.

## [0.9.161] — 2026-10-02

### Changed
- wiki: agents/ "Qwen 에이전틱 코딩 평가" 클러스터 draft 엔트리 3건 archived (cycle 1574). 대상: agents/qwen3-6-max-preview-llm-agentic-coding-evaluation / agents/qwen3-7-max-agent-model-evaluation-integration / agents/self-evolving-llm-qwen3-8-max-agent-harness-enhancement. 전부 confidence 1, JIT unused 30일+, 모델 버전명만 바꾼 동일 "신규 LLM 모델 평가/하네스 통합" auto-ingest boilerplate 변주. JIT search "qwen agentic coding model evaluation integration" top-3 결과 클러스터 밖 무관 항목만 반환 (신규 정보 없음).
- TODOS.md [P0]: git 히스토리 유실 발견 — curate 1~22번 배치(cycle 1496~1568) 포함 182개 커밋이 local/origin main 양쪽 모두에서 orphan 상태로 확인됨 (`pre-r6-20260926-0823` 태그로만 보존). 상세는 TODOS.md 참조.

### Note
- 본 CHANGELOG 는 2026-07-10 (entry #354, 0.9.160) 이후 장기간 미갱신 상태였음 — 그 사이 0.9.161~0.9.173 대역 커밋들도 위 유실 사고의 일부로 orphan 처리된 것으로 추정. 버전 번호를 0.9.161 로 재시작.

## [0.9.160] — 2026-07-10

### Added
- wiki entry #354 `infrastructure/react-useoptimistic-optimistic-ui-update-pattern` (cycle 1449): React 19 useOptimistic 낙관적 UI 업데이트. Server Action 응답 전 즉시 표시, 실패 시 자동 롤백. 목록 추가/삭제 패턴.

### Changed
- wiki 434 entries → 435 entries.

## [0.9.159] — 2026-07-10

### Added
- wiki entry #353 `infrastructure/nextjs-turbopack-dev-production-build-migration` (cycle 1447): Next.js Turbopack dev/production 빌드 마이그레이션. 속도 벤치마크, webpack 플러그인 대안, CSS 처리 차이, 마이그레이션 체크리스트.

### Changed

## [0.9.158] — 2026-07-10

### Added
- wiki entry #352 `infrastructure/nextjs-server-actions-form-mutation-api-route-alternative` (cycle 1445): Next.js Server Actions 폼 제출 + 뮤테이션. API Route 없는 직접 처리. useActionState, revalidatePath, Progressive Enhancement.

### Changed

## [0.9.157] — 2026-07-10

### Added
- wiki entry #351 `infrastructure/core-web-vitals-inp-interaction-to-next-paint-optimization` (cycle 1443): INP(Interaction to Next Paint) 최적화. startTransition/useDeferredValue/가상화/scheduler.postTask 패턴.

### Changed

## [0.9.156] — 2026-07-10

### Added
- wiki entry #350 `infrastructure/css-container-queries-component-responsive-design` (cycle 1441): CSS @container 컴포넌트 기반 반응형. viewport 대신 부모 크기 기준. Tailwind 4 @container 유틸리티 포함.

### Changed

## [0.9.155] — 2026-07-10

### Added
- wiki entry #349 `infrastructure/zod-v4-runtime-schema-validation-nextjs-api` (cycle 1439): Zod v4 런타임 스키마 검증. API Route + Server Actions 경계 방어. v3→v4 변경점, 스키마 파생 패턴.

### Changed

## [0.9.154] — 2026-07-10

### Added
- wiki entry #348 `infrastructure/nextjs-parallel-intercepting-routes-modal-pattern` (cycle 1437): Next.js @slot 병렬 라우트 + (.) 인터셉팅 라우트 조합 모달 패턴. URL 공유 가능 + 새 탭 전체 페이지 지원.

### Changed

## [0.9.153] — 2026-07-10

### Added
- wiki entry #347 `infrastructure/typescript-satisfies-operator-type-narrowing-without-widening` (cycle 1435): TypeScript satisfies 연산자. 타입 준수 확인 + 좁은 추론 타입 보존. as 단언 안전 대안, 설정 객체/enum 대체 패턴.

### Changed

## [0.9.152] — 2026-07-10

### Added
- wiki entry #346 `infrastructure/nextjs-react-suspense-streaming-ssr-loading-boundary` (cycle 1433): Next.js App Router React Suspense 스트리밍 SSR. loading.tsx 전체 경계 + 세분화 Suspense 병렬 스트림. 느린 데이터 TTFB 최적화.

### Changed

## [0.9.151] — 2026-07-10

### Added
- wiki entry #345 `infrastructure/nextjs-og-imagereponse-edge-dynamic-social-card` (cycle 1431): Next.js next/og ImageResponse로 Edge에서 동적 OG 이미지 생성. opengraph-image.tsx 자동 라우팅, Satori JSX→SVG→PNG 파이프라인, 커스텀 폰트 주입, CSS 제약 정리.

### Changed

## [0.9.143] — 2026-07-09

### Added
- wiki entry #337 `harness-engineering/ci-failure-detection-latency-manual-hub-mode` (cycle 1415): zero-touch INACTIVE 수동 모드 시 CI 실패 감지 지연 (~10시간). 인바운드 issue 생성은 되지만 자동 트리아지 없음. closed-loop-design 개선 후보.

### Changed
- wiki 418 entries.

## [0.9.150] — 2026-07-09

### Added
- wiki entry #344 `infrastructure/pnpm-catalog-workspace-version-management` (cycle 1429): pnpm v9+ catalog 기능. 워크스페이스 공유 패키지 버전 pnpm-workspace.yaml 단일 관리. devDependencies+overrides 이중 지정 예방, 명명된 catalog 지원.

### Changed
- wiki 425 entries.

## [0.9.149] — 2026-07-09

### Added
- wiki entry #343 `infrastructure/tailwind-prose-mdx-component-override` (cycle 1427): Tailwind Typography prose + MDX 컴포넌트 오버라이드. 헤딩 앵커, 외부링크 처리, Shiki 충돌 해결(not-prose/CSS 재정의), 위키 특화 컴포넌트 주입 패턴.

### Changed
- wiki 424 entries.

## [0.9.148] — 2026-07-09

### Added
- wiki entry #342 `infrastructure/nextjs-mdx-remote-shiki-syntax-highlight-config` (cycle 1425): next-mdx-remote/rsc + Shiki 코드 하이라이팅 설정. 커스텀 테마, 언어 추가, 메타데이터(파일명/라인 하이라이트), RSC 싱글톤 패턴.

### Changed
- wiki 423 entries.

## [0.9.147] — 2026-07-09

### Added
- wiki entry #341 `infrastructure/nextjs-hmac-cookie-private-site-auth` (cycle 1423): Next.js 단일 사용자 비공개 사이트 HMAC 쿠키 인증. ADMIN_PASSWORD + ADMIN_SECRET 환경변수 기반. 미들웨어 서명 검증 + HttpOnly/Secure/SameSite 보안 패턴.

### Changed
- wiki 422 entries.

## [0.9.146] — 2026-07-09

### Added
- wiki entry #340 `infrastructure/tailwind-v4-css-theme-config-migration` (cycle 1421): Tailwind CSS v4 @theme CSS 설정 전환. tailwind.config.js 제거 → CSS 변수 기반 @theme 블록으로 색상/폰트/간격 정의. @plugin 디렉티브, content 자동 감지.

### Changed
- wiki 421 entries.

## [0.9.145] — 2026-07-09

### Added
- wiki entry #339 `frontend-ai/prediction-model-factor-deadweight-detection-operational-analysis` (cycle 1419): 예측 모델 팩터 사문화 탐지. WAR 8% + park_factor 4% = 12% 가중치 실제 기여 0%. 데이터 버그가 오류 아닌 그럴듯한 값 반환 → 지표 경보 없이 사문화. moneyball W28 실측 사례.

### Changed
- wiki 420 entries.

## [0.9.144] — 2026-07-09

### Added
- wiki entry #338 `frontend-ai/hardcoded-baseline-accuracy-threshold-staleness` (cycle 1417): 하드코딩 정확도 기준선 사문화 패턴. 모델 개선 시 상수값 갱신 누락 → 오도적 UI 표시. 동적 계산 전환 권장.

### Changed
- wiki 419 entries.

## [0.9.142] — 2026-07-09

### Added
- wiki entry #336 `infrastructure/eslint-major-bump-plugin-compatibility-crash` (cycle 1413): eslint@9→10 메이저 bump + eslint-plugin-react@7.x resolveBasedir crash. dependabot PR 단독 업그레이드 시 CI lint 실패 패턴.

### Changed
- wiki 417 entries.

## [0.9.141] — 2026-07-09

### Added
- wiki entry #335 `infrastructure/pnpm-devdep-override-dual-source-lockfile-mismatch` (cycle 1411): pnpm devDependency + pnpm.overrides 동일 패키지 → 락파일 specifier mismatch. dep bump 후 pnpm install 미실행 시 CI 전체 동시 실패. 실측: cycle 1410 38건 CI failures.

### Fixed
- curate(cycle 1412): orphan links 3건 수정 — `harness-engineering/github-actions-inline-script-safe-patterns` → `infrastructure/github-actions-inline-script-safe-patterns` (3 entries: branched-state-local-fix-quality-drift, github-actions-cross-workflow-version-consistency-audit, github-actions-workflow-fix-end-to-end-checklist).

### Changed
- wiki 416 entries.

## [0.9.140] — 2026-07-08

### Added
- wiki entry #334 `harness-engineering/agentic-diagnosis-depth-adaptive-minimal-vs-thorough` (cycle 1408): 진단 깊이 적응 전략. 배치 위치/이슈 존재/직전 사이클 성공에 따라 최소-표준-심층 선택. 과잉 진단 비용 방지.

### Changed
- wiki 415 entries.

## [0.9.139] — 2026-07-08

### Added
- wiki entry #333 `harness-engineering/curate-chain-three-mandatory-artifacts` (cycle 1406): curate cycle 3 필수 아티팩트 (CHANGELOG + dashboard + 조건부 embed). explore-idea+curate = 작성+발행 쌍.

### Changed
- wiki 414 entries.

## [0.9.138] — 2026-07-08

### Added
- wiki entry #332 `harness-engineering/agentic-diagnosis-source-priority-open-issue-first` (cycle 1404): 진단 source 우선순위 — open issue 항상 첫 번째. 외부 이벤트 시간 민감도. chain별 주 source 매핑.

### Changed
- wiki 413 entries.

## [0.9.137] — 2026-07-08

### Added
- wiki entry #331 `harness-engineering/agentic-next-chain-recommendation-override-pattern` (cycle 1402): next_recommended_chain 추천 신호 vs 합법적 오버라이드 패턴. cycle 1390-1401 hit rate 83% (2 misses = open issue + SE 마커).

### Changed
- wiki 412 entries.

## [0.9.136] — 2026-07-08

### Added
- wiki entry #330 `project-ops/r6-todos-long-lived-accepted-constraint-vs-pending` (cycle 1399): R6 TODOS 항목 잔류 기간별 분류. 100+ 사이클 = 수용된 제약 (압박 없이 추적). BRANCHED 279 사이클 evidence.

### Changed
- wiki 411 entries.

## [0.9.135] — 2026-07-08

### Added
- wiki entry #329 `harness-engineering/agentic-batch-close-eligibility-decision-tree` (cycle 1397): JIT 검색 기반 inbound incident 배치 close 적격 판별 4단계 결정 트리. fingerprint → TODOS hit → wiki hit → R6 여부.

### Changed
- wiki 410 entries.

## [0.9.134] — 2026-07-08

### Added
- wiki entry #328 `harness-engineering/agentic-reactive-vs-proactive-chain-taxonomy` (cycle 1395): chain pool 반응형(이벤트 트리거) vs 능동형(상시 실행) 분류. 능동형이 유휴 상태 채움 — explore-idea/curate 90% steady-state 설계 원리.

### Changed
- wiki 409 entries.

## [0.9.133] — 2026-07-08

### Added
- wiki entry #327 `context-engineering/jit-search-work-prevention-gate-anti-redundancy-roi` (cycle 1393): JIT 검색 작업 예방 게이트 — 기존 해결책 발견 시 재분석 단락. 비대칭 ROI (search 1회 << 방지된 분석 비용). cycle 1390 2케이스 evidence.

### Changed
- wiki 408 entries.

## [0.9.132] — 2026-07-08

### Added
- wiki entry #326 `harness-engineering/inbound-incident-accumulation-r6-root-cause-persistence-signal` (cycle 1391): 동일 지문 CI 실패 누적 속도 = R6 루트 원인 미해결 신호. 배치 트리아지 vs fix-incident 분기 기준, TODOS 카운터 전략, JIT search 결정 변경 패턴. cycle 1390 60건 ws/vite incident evidence.

### Changed
- TODOS.md [P1] moneyball CI 카운터 264→324건 (cycle 1390, 60건 배치 close).
- TODOS.md [P0] BRANCHED 468/258 갱신.
- wiki 407 entries.

## [0.9.131] — 2026-07-07

### Added
- wiki entry #325 `harness-engineering/skill-evolution-retro-only-stability-signal` (cycle 1388): skill-evolution retro-only = SKILL 안정 확인 신호. SE #374-#381 8연속 retro-only / oscillation_n=223 / window shift artifact 판별 방법. chain dormancy (#321)의 거버넌스 레이어 대응.

### Changed
- wiki 406 entries.

## [0.9.130] — 2026-07-07

### Added
- wiki entry #324 `context-engineering/wiki-entry-compound-value-network-density` (cycle 1386): 위키 엔트리 복리 가치 — 연결 밀도 증가로 인한 지식 네트워크 효과. 404 entries = 메타 패턴 작성 단계 진입.

### Changed
- wiki 405 entries.

## [0.9.129] — 2026-07-07

### Added
- wiki entry #323 `context-engineering/agentic-incident-knowledge-crystallization` (cycle 1384): 에이전틱 incident knowledge 결정화 — 단일 incident에서 방사되는 엔트리 클러스터. cycle 1370 사례: 1 incident → 6개 엔트리 × 10 사이클 결정화. dense batch vs sparse session 비교.
- wiki entry #322 `harness-engineering/agentic-forced-vs-voluntary-chain-injection` (cycle 1382): 에이전틱 사이클 강제 vs 자발 chain 주입 다양성 메커니즘. 2-chain alternation lock + 강제 chain 10-20% 다양성 주입. cycle 1370 → entries #317-#321 파생.

### Changed
- wiki 404 entries.

## [0.9.128] — 2026-07-07

### Added
- wiki entry #322 `harness-engineering/agentic-forced-vs-voluntary-chain-injection` (cycle 1382): 에이전틱 사이클 강제 vs 자발 chain 주입 다양성 메커니즘. LLM 자유 선택이 2-chain alternation lock을 만들 때 강제 chain(skill-evolution/worker-triage)이 다양성 주입. cycle 1370 강제 chain 1회 → entries #317-#321 5개 파생.

### Changed
- wiki 403 entries.

## [0.9.127] — 2026-07-07

### Added
- wiki entry #321 `harness-engineering/agentic-chain-dormancy-as-health-signal` (cycle 1380): 에이전틱 chain 비발화 = 건강 신호 해석 패턴. 품질 chain(review-code/design-system) dormancy = 품질 안정, incident chain(fix-incident/worker-triage) dormancy = 활성 문제 없음. cycle 1371 SE #380 review-code dormancy 사례.

### Changed
- wiki 402 entries.

## [0.9.126] — 2026-07-07

### Added
- wiki entry #320 `harness-engineering/monitoring-alert-triage-sop` (cycle 1378): 모니터링 알림 triage SOP. 4단계 흐름(소스 분석→현재 상태→원인 변화→분류+대응). hub-self-report/hub-dispatch 신뢰도 차이 포함. 사이클 1370 3개 이슈 사례 적용.
- wiki entry #319 `harness-engineering/automated-incident-closure-grace-period-design` (cycle 1376): 자동 incident 종결 grace period 설계. transient 실패/배포 전파/모니터링 피드백 루프를 위한 3일 grace period 근거.

### Changed
- wiki 401 entries.

## [0.9.125] — 2026-07-07

### Added
- wiki entry #319 `harness-engineering/automated-incident-closure-grace-period-design` (cycle 1376): 자동 incident 종결 grace period 설계. transient 실패/배포 전파/모니터링 feedback loop를 고려한 3일 grace period 근거. incident-auto-close.yml 설계 문서.
- wiki entry #318 `harness-engineering/inbound-incident-branch-type-triage-matrix` (cycle 1374): 워커 inbound CI 실패 소스 브랜치 타입별 분류 매트릭스. main/PR/dependabot/stale 분류, incident-auto-close.yml 연동.

### Changed
- wiki **400 entries** (milestone). 🎉
- CHANGELOG 0.9.124 적용 (cycle 1375).

## [0.9.124] — 2026-07-07

### Added
- wiki entry #318 `harness-engineering/inbound-incident-branch-type-triage-matrix` (cycle 1374): 워커 inbound CI 실패 소스 브랜치 타입별 분류 매트릭스. main/PR/dependabot/stale 분류, incident-auto-close.yml 연동 동작, cycle 1370 사례.

### Changed
- wiki 399 entries.

## [0.9.123] — 2026-07-07

### Added
- wiki entry #317 `harness-engineering/monitoring-window-lag-false-positive-detection` (cycle 1372): 모니터링 시간 창 lag — fix 배포 후 생성되는 false positive 알림 판별. last-N-runs 창 기반 집계의 false positive 패턴, 판별 체크리스트, guard 옵션 A/B/C. cycle 1370 issue #2266 사례.

### Fixed
- `incident-auto-close.yml` local `actions/checkout@v5 → @v4` (BRANCHED 해소 시 regression 방지). cycle 1370.

### Changed
- wiki 398 entries.
- Issue #2266 closed (monitoring window lag false positive). Issue #2243 closed (dependabot branch expected failure). cycle 1370 worker-incident-triage.
- wiki entries `github-actions-0s-failure-self-report-blind-spot`, `github-actions-workflow-zero-second-failure-diagnosis` cycle 1370 evidence 갱신.

## [0.9.122] — 2026-07-07

### Added
- wiki entry #316 `harness-engineering/github-actions-workflow-fix-end-to-end-checklist` (cycle 1368): GH Actions 워크플로 픽스 E2E 체크리스트. BRANCHED 환경, 0s 실패 진단, 교차 버전 감사, 인라인 스크립트 안전 패턴, fix-stacking 방지 4-phase 종합. cycle 1350-1368 세션 패턴 synthesis.

### Changed
- wiki 397 entries.

## [0.9.121] — 2026-07-07

### Added
- wiki entry #315 `harness-engineering/ai-agent-external-version-confidence-calibration` (cycle 1366): AI 에이전트 외부 버전 추천 시 학습 컷오프 이후 릴리즈 불확실성 명시 패턴. repo 사용 현황이 AI 지식보다 우선. cycle 1350 checkout@v5 오진 사례.

### Changed
- wiki 396 entries.

## [0.9.120] — 2026-07-07

### Added
- wiki entry #314 `harness-engineering/github-actions-fix-stacking-anti-pattern` (cycle 1363): 근본 원인 미확정 상태에서 수정 누적 안티패턴. 각 실패 시도를 증거로 활용, 이진 탐색 원칙. cycle 1350 v5→v4 + heredoc composite fix 사례.

### Changed
- wiki 395 entries.

## [0.9.119] — 2026-07-06

### Added
- wiki entry #313 `harness-engineering/github-actions-cross-workflow-version-consistency-audit` (cycle 1361): 워크플로 픽스 전 교차 워크플로 버전 일관성 감사 패턴. AI 학습 컷오프로 인한 잘못된 버전 권장 방지. cycle 1350 checkout@v5→v4 불필요 변경 사례 (17개 workflow 모두 v5 사용 성공).

### Changed
- wiki 394 entries.

## [0.9.118] — 2026-07-06

### Added
- wiki entry #312 `harness-engineering/branched-state-local-fix-quality-drift` (cycle 1359): BRANCHED 상태 로컬 전용 픽스 CI 미검증 품질 드리프트. local fix = draft quality 원칙. cycle 1350 python3 -c 멀티라인 IndentationError 사례.

### Changed
- wiki 393 entries.

## [0.9.117] — 2026-07-06

### Added
- wiki entry #311 `infrastructure/github-actions-inline-script-safe-patterns` (cycle 1357): GH Actions run:| 블록 인라인 스크립트 4가지 안전 패턴 (single-line python3 -c, 별도 스크립트, jq, cat-to-tmp heredoc). heredoc 대안 포지티브 가이드. PR 리뷰 체크리스트.

### Changed
- wiki 392 entries.

## [0.9.116] — 2026-07-06

### Added
- wiki entry #310 `harness-engineering/github-actions-0s-failure-self-report-blind-spot` (cycle 1354): in-workflow `if:failure()` step이 YAML 파싱 0s 실패에서 절대 실행되지 않는 blind spot. cycle 1350 4일 무음 evidence. 외부 cross-workflow 모니터링 3가지 옵션.

### Fixed
- `silent-skip-tracker.yml` 0s YAML 파싱 실패 교차 스캔 step 추가 (cycle 1355): 최근 200건 run 중 duration<10s + failure 탐지 → threshold 3 → hub-self-report 이슈 자동 생성. 이전에는 어떤 알림도 발생하지 않는 blind spot.

### Changed
- wiki 391 entries.

## [0.9.115] — 2026-07-06

### Added
- wiki entry #309 `harness-engineering/branched-state-origin-main-targeted-fix-bypass` (cycle 1352): BRANCHED 상태에서 origin/main 직접 기반 타겟 픽스 브랜치 패턴. R6 없이 프로덕션 hotfix. cycle 1350 fix-incident (PR #2240) 실전 검증 패턴 박제.
- solution docs `ci-github-actions/2026-07-06-incident-auto-close-heredoc-column0-regression` (cycle 1350): PYEOF heredoc column-0 회귀 패턴. f433298e regression → PR #2240 fix. 재발 방지 체크리스트.

### Fixed
- `incident-auto-close.yml` PYEOF heredoc column-0 GitHub YAML 파서 실패 수정 (PR #2240, MERGED). 2026-07-03부터 20+ 연속 push 실패 해소. actions/checkout@v4 업그레이드.

### Changed
- wiki 390 entries.

## [0.9.114] — 2026-07-05

### Added
- wiki entry #308 `context-engineering/agentic-stale-entry-survival-vs-deletion-zero-jit-threshold` (cycle 1348): confidence 1 stale entry 45+days 0-JIT-hit 삭제 결정 프레임. lazy-enrichment 원칙의 임계값. 역참조 0 + 45일+ + JIT 0hit = 삭제 후보.

### Changed
- wiki 389 entries, 2619 edges.
- backlinks: `agentic-branched-state-production-content-lag` + `agentic-deferred-push-batch-timing-heuristics` 연결. `agentic-wiki-confidence-lifecycle` + #307/#308 연결.

## [0.9.113] — 2026-07-05

### Added
- wiki entry #307 `context-engineering/wiki-entry-confidence-upgrade-path` (cycle 1346): wiki entry confidence 1→5 승격 경로. auto-ingest→검증→시스템반영 단계별 trigger. JIT hit + 결정 변경 = confidence 3 조건.

### Changed
- wiki 388 entries, 2616 edges.

## [0.9.112] — 2026-07-05

### Added
- wiki entry #306 `harness-engineering/curate-cycle-compound-maintenance-value` (cycle 1344): curate 체인 1회에서 CHANGELOG + 대시보드 + backlink + lint 4개 유지보수 작업 동시 실행. N=20 배치에서 curate 55% 발화율 정당화.

### Changed
- wiki 387 entries, 2613 edges.

## [0.9.111] — 2026-07-05

### Added
- wiki entry #305 `harness-engineering/agentic-deferred-push-batch-timing-heuristics` (cycle 1342): 로컬 commit 누적 vs batch push 타이밍 결정 가이드. 즉시 push 신호 3가지(CI 지속 실패/JIT 저하/local>200 ahead) + 허브 push 이력 패턴.

### Changed
- wiki 386 entries, 2610 edges.

## [0.9.110] — 2026-07-05

### Added
- wiki entry #304 `harness-engineering/agentic-alternation-lock-architectural-audit-mechanism` (cycle 1339): 2-chain alternation lock 이 주기적 아키텍처 감사를 강제하는 메커니즘. cycle 1332 closed-loop-design 실증(Output/Feedback 갭 발견). 8-10 사이클마다 감사 chain 자연 발화.

### Changed
- wiki 385 entries, 2607 edges.

## [0.9.109] — 2026-07-05

### Added
- wiki entry #303 `context-engineering/agentic-pipeline-source-mix-quality-indicator` (cycle 1337): auto-ingest 파이프라인 소스 믹스(scout/gap-pull/manual) 가 지식 깊이 vs 너비 균형 건강 지표임. 분포 해석 가이드 + JIT 품질 연관 + confidence 승격 트리거.

### Changed
- wiki 384 entries, 2603 edges.

## [0.9.108] — 2026-07-05

### Added
- wiki entry #302 `reports/week-2026-28` (cycle 1335): 2026-06-27~07-04 주간 학습 리포트. 24 entries, 평균 confidence 1.9, source mix scout/gap-pull/manual.

### Changed
- wiki 383 entries, 2600 edges.

## [0.9.107] — 2026-07-05

### Added
- wiki entry #301 `context-engineering/agentic-branched-state-production-content-lag` (cycle 1333): BRANCHED 상태에서 354 로컬 commit 이 프로덕션 시스템(Vercel/GH Actions/JIT search)에 미반영되는 구조적 가시성 지연. 2차 효과(auto-ingest 중복, noise 희석) + 임계값 경험칙 + 탐지 스크립트.

### Changed
- wiki 382 entries, 2597 edges.

## [0.9.106] — 2026-07-05

### Added
- wiki entry #300 `harness-engineering/review-code-chain-retro-only-mature-codebase-signal` (cycle 1330): review-code 체인이 retro-only (변경 없음) 를 반환할 때 코드베이스 성숙도의 정상 신호임을 설명. 15+ 연속 retro-only 증거 (cycles 1155-1322, 96/96 PASS). 강제 코드 수정 역효과 경고.

### Changed
- wiki 381 entries, 2594 edges. 4개 연결 entry 에 backlink 추가.

## [0.9.105] — 2026-07-04

### Added
- wiki entry #298 `context-engineering/batch-session-content-jit-search-coverage-gap` (cycle 1325): 배치 세션에서 새 entry 추가 후 JIT 검색 coverage gap 원인(embeddings.json 미갱신) + 갱신 판단 기준 + 비용 트레이드오프.

### Changed
- wiki 379 entries, 2448 edges.

## [0.9.104] — 2026-07-04

### Added
- wiki entry #297 `harness-engineering/branched-state-cherry-pick-orphan-connection-cascade` (cycle 1323): BRANCHED 상태에서 origin/main 기반 PR을 cherry-pick할 때 connections이 origin-only entry를 참조해 orphan link 발생하는 cascade. 즉각 수정 절차 + 예방 전략.

### Changed
- wiki 378 entries, 2445 edges.

## [0.9.103] — 2026-07-04

### Added
- wiki entry #296 `project-ops/todos-priority-recurring-issue-counter-pattern` (cycle 1320): TODOS.md 반복 이슈 카운터 유지 패턴. 건당 새 항목 추가 대신 카운터 갱신 + 날짜만 업데이트. 이력은 git log 위임.

### Changed
- wiki 377 entries, 2442 edges.

## [0.9.102] — 2026-07-04

### Added
- wiki entry #295 `harness-engineering/github-actions-workflow-zero-second-failure-diagnosis` (cycle 1318): GH Actions 워크플로 0초 실패 (jobs 없음) 원인 진단 체크리스트. YAML 파싱 오류 / 권한 부족 / 이벤트 필터 / 브랜치 버전 불일치.

### Changed
- wiki 376 entries, 2440 edges.

## [0.9.101] — 2026-07-04

### Added
- wiki entry #294 `harness-engineering/blocked-pr-content-rescue-cherry-pick-local-main` (cycle 1316): Vercel rate-limit 차단 PR 내용을 local main에 cherry-pick으로 구출하는 패턴. BRANCHED 상태 orphan link 주의사항 + 판단 기준표.

### Changed
- wiki 375 entries, 2437 edges.

## [0.9.100] — 2026-07-04

### Added
- wiki entry #293 `infrastructure/claude-plan-rate-limit-cron-automation-resilience` (cycle 1314): Claude Plan 일일 Sonnet 한도 소진 시 cron 자동화 실패 패턴. healthcheck early-exit 설계 + rate limit vs token 만료 구분표 + cron 재스케줄 전략.

### Changed
- wiki 374 entries, 2434 edges.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 320+ / origin 126. push/rebase 필요.
- **[P1] moneyball repo**: ws/vite CVE 미해소 (264건 close).

## [0.9.99] — 2026-07-04

### Added
- wiki entry #292 `harness-engineering/branched-state-local-lint-false-positive-signal-drift` (cycle 1312): BRANCHED 상태에서 로컬 lint 신호 오염 패턴. origin 20+ ahead 시 curate chain 이 이미 수정된 문제 재감지 → retro-only 원인. 교차 검증 명령어 + 신뢰도 표 포함. (PR #2138 local cherry-pick)

### Changed
- wiki 373 entries, 2432 edges.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 316+ / origin 126. push/rebase 필요.
- **[P1] moneyball repo**: ws/vite CVE 미해소 (264건 close).

## [0.9.98] — 2026-07-03

### Batch Summary — cycles 1290-1309 (N=20)

#### Fixed
- `gemini-key-health.yml` GH_REPO env 추가 (cycle 1290): checkout 없는 job 에서 `gh issue create` 실패 해소.
- `gemini-key-health.yml` 503/500 TRANSIENT 분류 (cycle 1296): 서버 일시 과부하 false-positive alert 차단.

#### Added
- wiki entry #288 `infrastructure/github-actions-gh-cli-checkout-missing-gh-repo-env`
- wiki entry #289 `infrastructure/gemini-api-http-status-key-health-classification`
- wiki entry #290 `infrastructure/vercel-deploy-rate-limit-auto-merge-blocked`
- wiki entry #291 `infrastructure/github-actions-monitoring-smoke-alert-isolation`

#### Changed
- wiki 372 entries, 2429 edges.
- SE #376 (cycle 1291) retro-only: worker-incident-triage 자연 oscillation. oscillation_n 218.
- SE #377 (cycle 1300) milestone retro-only. oscillation_n 219.

#### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 305+ / origin 98. push/rebase 필요.
- **[P0] PR #2138**: Vercel rate-limit blocked since 2026-06-29. empty commit retrigger 필요.
- **[P1] moneyball repo**: ws/vite CVE 미해소.

## [0.9.97] — 2026-07-03

### Added
- wiki entry #291 `infrastructure/github-actions-monitoring-smoke-alert-isolation` (cycle 1303): GH Actions monitoring job smoke/alert step 격리 패턴. alert step 실패 시 감지 결과 가시성 저하 — `continue-on-error` / 별도 job 분리 설계 비교.

### Changed
- wiki 372 entries, 2429 edges.
- cross-links: #288→#289, #289→#290, #291→{#288,#289} 추가 (2429 edges).
- cycles 1302-1303 chain: curate × 1 / explore-idea × 1.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 300+ / origin 98. 3+ local-only fixes pending.
- **[P0] PR #2138**: Vercel rate-limit blocked. empty commit retrigger 필요.

## [0.9.96] — 2026-07-03

### Added
- wiki entry #290 `infrastructure/vercel-deploy-rate-limit-auto-merge-blocked` (cycle 1299): Vercel 배포 100/일 한도 초과 시 PR required check 실패 → auto-merge 영구 차단. 24h 후 재트리거 없는 이유 + empty commit 해결 패턴.

### Changed
- wiki 371 entries, 2424 edges.
- cycles 1299-1300 chain: explore-idea × 1 / SE #377 milestone retro-only × 1.
- SE #377 cycle 1300 milestone. oscillation_n 219. SKILL 구조 건전.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 295+ / origin 98. 3 local-only workflow fixes pending.
- **[P0] PR #2138**: Vercel rate-limit blocked (2026-06-29). empty commit retrigger 필요.
- **[P1] moneyball repo**: ws/vite CVE 미해소.

## [0.9.95] — 2026-07-03

### Fixed
- `gemini-key-health.yml` 503/500 false-positive alert 차단 (cycle 1296, commit `e7c31f3c`): 서버 일시 과부하(503) 를 key 불량으로 오분류 → 알림 발생. `TRANSIENT` 분류 추가, `UNHEALTHY` 목록 제외.

### Added
- wiki entry #289 `infrastructure/gemini-api-http-status-key-health-classification` (cycle 1296): Gemini API HTTP 상태코드 → key 건강 분류 기준. 503/500=일시, 429+limit:0=영구, 401/403=auth 실패.

### Changed
- wiki 370 entries, 2422 edges.
- cycles 1294-1296 chain: curate × 1 / review-code × 1 / explore-idea × 1.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 290+ / origin 98. 3 local-only workflow fixes pending push.
- **[P1] moneyball repo**: ws/vite CVE 미해소.

## [0.9.94] — 2026-07-03

### Added
- wiki entry #288 `infrastructure/github-actions-gh-cli-checkout-missing-gh-repo-env` (cycle 1293): GH Actions job 에서 checkout 없이 gh CLI 호출 시 `fatal: not a git repository` 실패 패턴. `GH_REPO` env var 해결법.

### Changed
- wiki 369 entries, 2420 edges.
- cycles 1292-1293 chain: curate × 1 / explore-idea × 1.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 285+ / origin 98 (2026-07-03). 3 local-only fixes pending push.
- **[P1] moneyball repo**: ws/vite CVE 미해소.

## [0.9.93] — 2026-07-03

### Fixed
- `gemini-key-health.yml` issue 생성 실패 해소 (cycle 1290, commit `f8ca916d`): checkout 없는 job 에서 `gh issue create` 가 `fatal: not a git repository` 로 실패. `GH_REPO: ${{ github.repository }}` env 추가로 gh CLI 가 git context 없이 동작.

### Changed
- wiki 368 entries, 2418 edges (변화 없음).
- cycles 1288-1291 chain: curate × 1 / SE #376 retro-only × 1 / fix-incident × 1 / skill-evolution × 1.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 278 / origin 98 (2026-07-03). `incident-auto-close.yml` + `gemini-key-health.yml` fix push 포함.
- **[P1] moneyball repo**: ws/vite CVE 미해소.

## [0.9.92] — 2026-07-02

### Added
- wiki entry #287 `context-engineering/wiki-catch-all-category-redistribution-pattern` (cycle 1287): catch-all 카테고리 재분배 결정 트리. cross-sim 0.99 = catch-all 오염 vs 진짜 도메인 수렴 구분. harness-engineering 185→14 실증.

### Changed
- wiki 368 entries, 2418 edges.
- cycles 1285-1287 chain: curate × 2 / explore-idea × 1.
- decision-framework entry: redistribution-pattern cross-link 추가.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 271+ / origin 97 (2026-07-02). `incident-auto-close.yml` fix push 포함.
- **[P1] moneyball repo**: ws/vite CVE + CREDIT_EXHAUSTED 미해소.

## [0.9.91] — 2026-07-02

### Fixed
- `public/embeddings.json` 37.7% stale chunks 해소 (cycle 1283): 172-entry 카테고리 마이그레이션 후 `pnpm embed-content` 미실행. 2504 청크 중 943개 stale `harness-engineering/*` slug → JIT 검색 404 URL 반환. `pnpm embed-content` 재실행 → 2709 청크, stale 0.

### Added
- wiki entry #285 `context-engineering/wiki-category-migration-execution-runbook` (cycle 1281): 카테고리 마이그레이션 실행 런북. 2-phase 배치 스크립트, search-hits slug 리맵, CLAUDE.md 경로 감사, embeddings Phase 4.
- wiki entry #286 `context-engineering/embedding-index-staleness-detection-after-slug-migration` (cycle 1284): 임베딩 staleness 감지 쿼리 + freshness 점검 패턴. 재생성 기준 정의.

### Changed
- search-hits.json 56-slug 리맵 (cycle 1282): category rebalance 후 JIT Unused 227 → 172.
- wiki 367 entries, 2412 edges (cross-links 갱신).
- cycles 1281-1284 chain: curate × 1 / fix-incident × 1 / explore-idea × 2.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 261+ / origin 97 (2026-07-02). `incident-auto-close.yml` fix push 포함. auto-ingest PR stall 지속.
- **[P1] moneyball repo**: ws/vite CVE + CREDIT_EXHAUSTED 미해소.

## [0.9.90] — 2026-07-02

### Fixed
- `incident-auto-close.yml` YAML block scalar + Python heredoc column-0 충돌 수정 (cycle 1270, commit `79b131a6`). `python3 - <<'PYEOF'` → `python3 -c "..."` 교체. GitHub YAML parser 의 block scalar 조기 종료 방지. **로컬 완료, push 대기**.
- wiki orphan links 2건 정리 (cycle 1271): `hub-pull-evidence-tracking` 의 dead connections 올바른 slug 로 교정.
- wiki isolated nodes 3건 정리 (cycle 1271): weekly-report week-2026-25/26/27 connections 연결.

### Added
- Solution doc `docs/solutions/ci-github-actions/2026-05-01-notify-workers-heredoc-eof-gap.md` Variant 2 추가 (cycle 1272): YAML block scalar column-0 heredoc body → GitHub workflow file issue 패턴 박제. 재발 4회+ 통합 문서.

### Changed
- **wiki 대규모 카테고리 리밸런싱** (cycles 1274-1278): 172/240 outlier entries 재분류. harness-engineering 185→14 entries (92% 감소). 배포:
  - context-engineering +42 (agentic-* 클러스터 이전)
  - infrastructure +38 (agentic-ci/deploy/infra 이전)
  - agents +8 / prompt-engineering +9 / project-ops +9 증가
- CLAUDE.md 내 하드코딩 경로 3개 갱신 (drift-detection, question-own-defaults, cross-fork-feedback-sync).
- cycles 1270-1279 chain: fix-incident × 1 / curate × 6 / explore-idea × 1 / review-code × 1.
- health check 10.0/10 유지 (cycle 1273): tsc/eslint/vitest 전부 clean.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 257 / origin 97 (2026-07-02). `incident-auto-close.yml` fix push 포함. auto-ingest PR 10+ 건 Vercel rate-limit stall.
- **[P1] moneyball repo**: ws/vite CVE + CREDIT_EXHAUSTED — `pnpm update ws vite` push + Anthropic 결제 필요.

## [0.9.89] — 2026-07-01

### Fixed
- cycle 1250 SE #375 milestone (1250 % 50 = 0) trigger 3 forced. SKILL A+B+C patch 완료 정합 → retro-only.
- #2206 inbound close (worker CREDIT_EXHAUSTED = R6 결제 영역).
- **manual batch session** (07-01 daily-fire auth 실패 후 사용자 override) — cycle 1250-1269 진행.

### Changed
- cycles 1250-1269 (20 cycles manual). chain: SE × 1 (#375), worker-triage × 3, curate × 6, explore-idea × 4, review-code × 3, fix-incident × 3.
- SE oscillation 217 유지 (batch 안 1회만 SE forced).
- retro-only 95% (incident steady-state — 30일 이전 batch cleanup 효과 지속).

### Infra
- **07-01 daily-fire auth 실패**: `claude-hub-daily` tmux session 안 claude TUI 401. root cause = session 별 login 독립. manual override 로 batch 완주.
- daily-fire 시각 08:21 KST 유지 (rate limit reset margin OK).

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 96 / origin 217.
- **[P1] moneyball repo**: ws/vite CVE + CREDIT_EXHAUSTED — `pnpm update ws vite` push + Anthropic 결제 필요.
- **daily-fire session auth**: tmux `claude-hub-daily` attach 후 `/login` 필요 시 수동.

## [0.9.88] — 2026-06-25

### Fixed
- moneyball inbound incidents 80건 batch-close (cycle 1210). 누적 263건 (이전 183건). Vercel 배포 실패 ~40 + CI 실패 ~40 — ws/vite CVE audit gate 재발 패턴.
- `incident-auto-close.yml` bash pipe subshell 카운터 버그: `CLOSED/SKIPPED=0` 표시 오류 → process substitution 으로 수정 (cycle 1213). 실 close 동작은 기존에도 정상.
- `incident-auto-close.yml` `--limit 200` hard cap → `--limit 500` 상향 (cycle 1221). backlog 200+ 시 silent miss 방어.
- `scripts/category-rebalance.mjs` comma expression ESLint warning 해소 (cycle 1214). ESLint 0 warnings 달성.

### Added
- wiki #332: `bash-pipe-subshell-variable-isolation-monitoring-trap` (conf3) — pipe-while 서브셸 변수 격리 패턴 + GH Actions 실증 (cycle 1217).
- wiki #333: `agentic-closed-loop-self-repair-workflow-bug-discovery-fix` (conf3) — 허브 자체 workflow 버그 발견·수정 폐루프 패턴 (cycle 1225). 334 total entries.
- TODOS P0/P1 갱신: auto-ingest PR 블로킹 11→24건, batch-close 누적 183→263건 (cycle 1219).

### Changed
- cycles 1210-1229 chain breakdown: worker-incident-triage × 2 (success 1) / explore-idea × 3 (success 2) / curate × 4 / fix-incident × 3 (success 2 + partial 1) / review-code × 2.
- `incident-auto-close.yml` 안정화 (3건 수정 이력 cycle 1047~1221).

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 521 / origin 169 (cycle 1219 시점). auto-ingest PR 24건 audit gate block (매일 증가 중).
- **[P1] moneyball repo**: ws/vite CVE 지속. `pnpm update ws vite` + push 사용자 영역. batch-close 누적 263건.

## [0.9.87] — 2026-06-22

### Fixed
- moneyball Vercel 배포 실패 + CI 19건 batch-close (cycle 1201). 누적 183건. Vercel 18 / CI 1 비율 — Vercel 배포 실패 비중 급증.
- cycle 1200 SE #374 milestone (1200 % 50 = 0) trigger 3 forced. SKILL A+B+C patch 완료 정합 → retro-only.

### Changed
- cycles 1200-1209 chain breakdown: skill-evolution × 1 (#374 milestone) / worker-incident-triage × 1 / curate × 3 / explore-idea × 2 / review-code × 1 / fix-incident × 1 / 기타 retro-only.
- SE oscillation 215→216 누적.
- retro-only 80%+ 유지 (incident steady-state).

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 158 / origin 391 (cycle 1200 시점, +58 origin since 1190). auto-ingest PR 11+건 audit gate block.
- **[P1] moneyball repo**: ws/vite CVE + Vercel 배포 실패 누적 183건. `pnpm update ws vite` + Vercel 배포 점검 사용자 영역.



## [0.9.86] — 2026-06-21

### Fixed
- moneyball CI ws/vite + Vercel 배포 실패 12건 batch-close (cycle 1190). 누적 164건. (CI 4 + Vercel 8 mix burst — 새 incident 유형 Vercel 배포 실패 추가)

### Changed
- cycles 1190-1199 chain breakdown: worker-incident-triage × 1 (success burst close) / curate × 4 / explore-idea × 2 / review-code × 1 / fix-incident × 1 / 기타 retro-only.
- retro-only 85%+ 유지.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 147 / origin 333 (cycle 1190 시점, +50 origin since 1160). auto-ingest PR 11+건 audit gate block 지속.
- **[P1] moneyball repo**: ws/vite CVE + Vercel 배포 실패 누적 164건. `pnpm update ws vite` push 사용자 영역.



## [0.9.85] — 2026-06-19

### Fixed
- moneyball CI ws/vite CVE **47건 batch-close** (cycles 1160/1164/1171/1180). 누적 152건. 4 burst pattern (30/14/2/1).

### Changed
- cycles 1160-1189 (30-cycle batch) chain breakdown: worker-incident-triage × 4 (1160/1164/1171/1180 success burst close) / curate × 8 / explore-idea × 6 / review-code × 4 / fix-incident × 2 / 기타 retro-only.
- retro-only 85%+ (incident burst 안정 phase, batch session SE forced spam 차단 효과).

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 116 / origin 283 (cycle 1160 시점). auto-ingest PR 11+건 audit gate block 지속.
- **[P1] moneyball repo**: ws/vite CVE 누적 152건. `pnpm update ws vite` push 사용자 영역.



## [0.9.84] — 2026-06-19

### Fixed
- moneyball CI ws/vite CVE 43건 batch-close (cycles 1151/1153). 누적 105건. burst pattern 2회 (1151=30건, 1153=13건).
- cycle 1150 SE #373 milestone (cycle_n % 50 = 0) trigger 3 forced. SKILL 변경 X (A+B+C 패치 완료 정합) → retro-only.

### Changed
- cycles 1150-1159 chain breakdown: skill-evolution × 1 (#373 milestone) / worker-incident-triage × 3 / curate × 3 / explore-idea × 1 / review-code × 1 / fix-incident × 1.
- SE oscillation 214→215 누적 (#373 milestone).
- retro-only 70% (incident burst 처리 후 안정 — cycle 1151 burst 직후 cleanup phase 유지).

### Carry-over (R6 사용자 영역, 갱신)
- **[P0] BRANCHED divergence**: local 105 / origin 217 (cycle 1150 시점, +12 local / +61 origin since 1140). auto-ingest PR 11+건 audit gate block 지속.
- **[P1] moneyball repo**: ws/vite CVE 누적 105건. `pnpm update ws vite` push 사용자 영역.



## [0.9.83] — 2026-06-19

### Fixed
- **`develop-cycle-hub` SKILL** A 정의 patch (SE #372 cycle 1145). skip 조건 (A) 명단 비교 = SE chain 제외 후 비교 — SE 자체 진입/탈퇴 noise 차단. SE forced spam 무한 반복 root cause 해소 (cycle 1121/1122/1144/1145 4회 evidence). [B 패치(cycle 1123) + A 패치(cycle 1145) = SE skip 조건 완전 안정화]

### Changed
- cycles 1140-1149 chain breakdown: review-code × 2 (light + heavy) / curate × 3 / explore-idea × 2 / skill-evolution × 2 (#371 retro-only + #372 success) / worker-incident-triage × 1.
- SE oscillation 212→214 누적 (#371/#372).
- retro-only 60% (incident steady-state — batch 1140-1149 변동 없음 + cycle 1130 burst close 효과 지속).

### Carry-over (R6 사용자 영역, 갱신)
- **[P0] BRANCHED divergence**: local 93 / origin 156 (cycle 1140 시점). auto-ingest PR 11건 audit gate block 지속.
- **[P1] moneyball repo**: ws/vite CVE 누적 62건. `pnpm update ws vite` push 사용자 영역.



## [0.9.82] — 2026-06-19

### Fixed
- **JIT search threshold** 0.87 → 0.85 (cycle 1136). E5 한국어+영어 mix 환경 절대값 한계 보강 (cycle 526 영어 기준 0.87 → mix 환경 0.85). noMatch 70% (513/728) 일부 해소 — "manual batch session oscillation" 등 의미상 hit query unblock.
- moneyball CI ws/vite CVE 19건 batch-close (cycle 1130). 누적 62건.

### Changed
- `content/harness-engineering/e5-multilingual-embedding-query-passage-prefix-requirement.mdx` threshold section 갱신 (cycle 1137). 0.87→0.85 patch 역사 + 한국어+영어 mix 측정 evidence 박제.
- `content/harness-engineering/skill-evolution-skip-condition-mode-dependency.mdx` description keyword 보강 (cycle 1133). "manual batch session oscillation steady-state" + "meta-skill-evolution recursive" 추가.
- embeddings.json 재빌드 (cycle 1135, 2504 chunks, 133s). wiki #331/#332 + #332 patch 인덱싱.
- cycles 1130-1139 chain breakdown: worker-incident-triage × 2 / curate × 3 / review-code × 1 / explore-idea × 2 / fix-incident × 2.

### Carry-over (R6 사용자 영역, 1130 시점 갱신)
- **[P0] BRANCHED divergence**: local 81 / origin 156 (cycle 1130 시점, +25/+32). auto-ingest PR 11건 audit gate block 지속.
- **[P1] moneyball repo**: ws/vite CVE 누적 62건 미해결. `pnpm update ws vite` push 사용자 영역.



## [0.9.81] — 2026-06-18

### Added
- `content/harness-engineering/skill-evolution-skip-condition-mode-dependency.mdx` — SKILL skip 조건 mode 종속 결함 (zero-touch vs manual batch session) — wiki #332, cycle 1126. meta-skill-evolution 패턴.

### Fixed
- **`develop-cycle-hub` SKILL** skip 조건 patch: `(A AND B)` → `(A AND (B OR C))` (SE #370 cycle 1123). C = `oscillation_n ≥ 5`. manual batch session 시 SE 점유율 자연 미달 보강 — SE forced spam 무한 반복 차단.
- moneyball CI ws/vite CVE inbound **4건 batch-close** (cycles 1124/1128). 누적 43건.
- `docs/solutions/ci-github-actions/2026-05-12-pr-branch-old-base-audit-failure.md` recurrence 3→4 (cycle 1120) — playbook hub intra-repo evidence row 추가. cross-repo + intra-repo 동일 메커니즘 증명.

### Carry-over (R6 사용자 영역)
- **[P0] BRANCHED divergence**: local 68 / origin 124. cycle 1112/1117 fix origin 미반영 → auto-ingest PR Auto Merge 10건 audit gate block (#1670/#1650/#1611/#1534/#1532/#1531/#1530/#1529/#1528/#1527). `git pull --rebase` 또는 `git merge` 후 push 필요.
- **[P1] moneyball repo**: ws/vite CVE 누적 43건 미해결. `pnpm update ws vite` push 사용자 영역.

### Changed
- wiki 331→332 entries.
- cycles 1120-1129 chain breakdown: fix-incident × 2 / skill-evolution × 3 (#368/#369/#370) / worker-incident-triage × 1 / curate × 2 / explore-idea × 1 / review-code × 1.
- SE oscillation 209→212 누적. C 경로 신규 dogfood 발화 evidence 박제.

## [0.9.80] — 2026-06-17

### Added
- `content/harness-engineering/wiki-journal-append-only-lint-false-positive-status.mdx` — journal append-only 정책 vs lint Long In-Progress 구조적 오경보 수정 기록 (wiki #329, cycle 1109).
- `content/infrastructure/pnpm-transitive-cve-audit-gate-fix-pattern.mdx` — pnpm 간접 의존성 CVE audit gate 실패 수정 패턴 (wiki #330, cycle 1114). overrides vs devDep pin 판단 기준.
- `content/harness-engineering/cross-fork-ci-failure-fix-propagation-boundary.mdx` — cross-fork CI 실패 수정 전파 경계 — 허브 트리아지 ≠ 워커 코드 수정 (wiki #331, cycle 1116). 36건 CVE wave evidence.

### Fixed
- **playbook audit gate**: vite <=8.0.15 (GHSA-fx2h-pf6j-xcff) + protobufjs <=8.4.0 (GHSA-wcpc-wj8m-hjx6) CVE 패치 (cycle 1112). `vite ^8.0.16` devDependency 직접 pin + `pnpm.overrides protobufjs>=8.4.1`. audit high severity 0건.
- `lint-content.mjs` Long In-Progress journal 제외 — append-only 구조적 오경보 24건 → 0건 (cycle 1109, `3499d1b`).
- `vite` exact pin `8.0.16` → `^8.0.16` — 미래 patch 업데이트 차단 해소 (cycle 1117). redundant `pnpm.overrides.vite` 제거.
- moneyball CI ws/vite CVE wave #1584~1669 **39건 batch-close** (cycles 1110-1117). root cause: ws <8.21.0 + vite <=8.0.15 moneyball 미수정. TODOS.md [P1] 갱신.

### Changed
- wiki 328→331 entries (cycle 1109-1116). JIT search embeddings 재빌드 (2484 chunks, 6 신규 entries 인덱싱 — cycle 1113).
- `data/search-hits.json` totalQueries 764 (hub cycle 1103-1110 누적). `wiki grave 진단법` H2 alias 추가 (JIT noMatch 개선).
- cycles 1110-1117: worker-incident-triage × 5 / fix-incident × 2 / curate × 2 / explore-idea × 2 / review-code × 1.

## [0.9.79] — 2026-06-15

### Added
- `content/harness-engineering/llm-agent-observability-spanlens-trace-monitoring.mdx` — Spanlens LLM agent trace + cost tracking 오픈소스 관측 패턴 (cycle 1089, blog-autopilot #164 scout 위키화).
- `docs/solutions/develop-cycle-hub/2026-06-11-index-md-rebase-conflict-auto-regenerate.md` — INDEX.md rebase conflict N=3 해결책. `_compiled-truth.md` develop-cycle-hub N=3 달성 (cycle 1087): fake-batch anti-pattern / connections-slug-orphan / INDEX.md-rebase-conflict 3 패턴 메타 박제.

### Fixed
- blog-autopilot #164 (Spanlens LLM observability scout) — wiki entry 박제 후 close (cycle 1089).
- blog-autopilot #218 (Claude 5 Fable model 업그레이드 scout) — BLOG_LLM_MODEL_OVERRIDE env 인프라 기존 지원 확인, 모델 GA 대기 carry-over (cycle 1088).
- #1568/#1569/#1570/#1571 dependabot/CI esbuild vuln GHSA-gv7w-rqvm-qjhr — moneyball worker 영역 systemic carry-over (vite/vitest 업그레이드 필요), hub 차원 batch-close (cycle 1090-1091).
- memory/.bak 파일 12건 정리 + 스테일 project memory 갱신 (cycle 1091: hub 1042→1091, wiki 310→324, BRANCHED 11/0→15/28).

### Changed
- wiki 322→324 entries (week-2026-24 + Spanlens). JIT search 669 invocations (hit rate 28.6%).
- cycles 1085-1091: worker-incident-triage × 2 / curate × 2 / explore-idea × 1 / data-sync × 1.

## [0.9.78] — 2026-06-10

### Added
- `.github/workflows/incident-auto-close.yml` schedule cron — 매일 06:30 KST 자동 fire (cycle 1073, cycle 1053 ship 8일 carry-over 해소). hub open inbound,incident 의 fingerprint commit 워커 main 매칭 + grace 3d → auto-close + comment.
- `docs/solutions/blog-autopilot/2026-06-10-silent-fail-permanence.md` — N=3 항구화 (cycle 1072).
- cycle 1070-1080: 자율 batch 11 cycle (SE x4 #362-363 oscillation 200 milestone / worker-incident-triage 322 close / closed-loop-design 2 ship / curate heavy wiki baseline / explore-idea scout 카타로그 / review-code heavy null-hypothesis 4번째).

### Fixed
- blog-autopilot `auto-publish.yml` timeout-minutes 180→240 — silent-fail N=3 항구화 (cycle 1072, blog@35dae95). 4/27 패턴 누적 (#118 5/27 / #152 5/31 / #199 6/9) cancelled 차단.
- `package.json` pnpm.overrides `shell-quote >=1.8.4` — CI pnpm audit critical 해소 (cycle 1077, GHSA-w7jw-789q-3m8p).

### Changed
- cycles 1057-1080: 8일 backlog 322 issue close (moneyball lesson-pending 310 + hub inbound 12 + blog auto-discard + silent-fail 3 close). 3 repo 정리.
- wiki baseline 박제: 322 entries / 49% utilization / 71.3% noMatch ratio (cycle 1074 measurement).
- SE oscillation 195→200 (5 fast-path: SE #357-363).

## [0.9.77] — 2026-05-26

### Changed
- cycle 1023: explore-idea SUCCESS — entry #289 claude-max-subscription-github-actions-self-hosted-runner-pattern (OAuth 24h expire → self-hosted+CLI, blog-autopilot issue-agent fix 2026-05-26 evidence). wiki 304.
- cycle 1022: curate SUCCESS — wiki lint CLEAN 303 entries. isolated 0 (week-2026-22 → week-2026-21 체인). journal 051/052 cross-link.
- cycle 1021: skill-evolution SE #346 fast-path — review-code window 이탈 (cycle 996 단발, sliding window artifact). oscillation 183회.
- cycle 1020: worker-incident-triage SUCCESS — 14 inbound incident issues batch-close (moneyball develop-cycle branch Vercel/CI noise, plan #9 stale). git pull 44 commits fast-forward.

### Fixed
- blog-autopilot issue-agent.yml: ubuntu-latest + claude-code-action OAuth → self-hosted [home] + claude CLI 직접 (Max 구독 활용, ANTHROPIC_API_KEY 제거). 6건 이슈 처리 확인.

## [0.9.73] — 2026-05-23

### Changed
- cycle 1019: curate SUCCESS — wiki lint CLEAN 288 entries. merge origin/main (Geeknews #1167 Daily Ingest 4 entries + moneyball raw). BRANCHED 해소 + push 52 commits. embed-on-push.yml 발화 → embeddings 영구 갱신. CHANGELOG 0.9.73.

## [0.9.72] — 2026-05-23

### Changed
- cycles 1018. explore-idea SUCCESS — entry #284 agentic-branched-state-jit-search-accuracy-degradation (BRANCHED 46+ ahead → embed-on-push.yml 미발화 → JIT search stale, 세션 내 pnpm embed-content 복구). wiki 284.

## [0.9.71] — 2026-05-23

### Changed
- cycles 1016~1017. cycle 1016: skill-evolution SE #345 fast-path — 명단 6→5 (worker-incident-triage cycle 1013 탈퇴 + closed-loop-design window slide 재진입). oscillation 182회. cycle 1017: explore-idea SUCCESS — entry #283 agentic-wiki-metric-false-positive-yaml-format-assumption (YAML list/array 두 format 혼재 시 측정 스크립트 false positive — 78%→0% 오보 사례).

## [0.9.70] — 2026-05-23

### Changed
- cycles 1013~1015. cycle 1013: worker-incident-triage SUCCESS — issue #1166 close (moneyball predictions/[date] bot literal URL → DB invalid input syntax, notFound() + date validation guard ship). cycle 1014: explore-idea SUCCESS — entry #282 nextjs-dynamic-route-param-validation-bot-literal-url-guard (봇 리터럴 URL 접근 → %5Bdate%5D DB 오류 방어 패턴). cycle 1015: curate SUCCESS — entry #279 측정 오류 수정 (78% zero → 0% zero, avg 0.84 → 6.25; array format 누락 버그). frontmatter category 따옴표 제거 1건.

## [0.9.65] — 2026-05-22

## [0.9.69] — 2026-05-22

### Changed
- cycles 1010~1012. cycle 1010: dimension-cycle SUCCESS — closed-loop-health dashboard 458 cycles gap 복구 (cycle 551→1009). meta-pattern dispatch: auto_updated:true SKILL 미통합. cycle 1011: explore-idea SUCCESS — entry #281 agentic-auto-update-contract-drift-frontmatter-skill-mismatch (선언↔구현 불일치 = 458 cycle silent failure 패턴). cycle 1012: curate SUCCESS — wiki lint CLEAN 281 entries, compound 1006~1012, CHANGELOG 0.9.69. SE oscillation 180회 steady-state. N=20 batch (993~1012) 완료.

## [0.9.68] — 2026-05-22

### Changed
- cycles 1005~1009. cycle 1005: curate SUCCESS — wiki lint CLEAN 278 entries, compound 1002~1004, CHANGELOG 0.9.66. cycle 1006: explore-idea SUCCESS — entry #279 agentic-wiki-connection-graph-health-metrics (78% entries w/ 0 connections, harness-engineering avg 1.75 vs others 0). SE B FAIL → SE #344 마커 박제. oscillation 179회. cycle 1007: skill-evolution SE #344 fast-path — 명단=6 동일, MIGRATION-PATH append, oscillation 180회. cycle 1008: explore-idea SUCCESS — entry #280 agentic-context-compaction-commit-density-survival (LLM compaction 시 cycle-retro 커밋 구조가 요약 anchor 역할, 직접 evidence). cycle 1009: curate SUCCESS — wiki lint CLEAN 280 entries, cross-links #279↔#280 추가, compound 1005~1008. closed-loop-health missing entry 발견 (14 hits, explore-idea 후보).

## [0.9.67] — 2026-05-22

### Changed
- cycles 1005~1007. cycle 1005: curate SUCCESS — wiki lint CLEAN 278 entries, compound 1002~1004, CHANGELOG 0.9.66. cycle 1006: explore-idea SUCCESS — entry #279 agentic-wiki-connection-graph-health-metrics (278 entries: 78% zero connections, harness-engineering avg 1.75 vs others avg 0, cross-category connectivity ~0). SE A PASS + B FAIL (window 987-1006 SE=2/20=10%). cycle 1007: skill-evolution SE #344 fast-path — 명단=6 동일, MIGRATION-PATH append, oscillation 180회 steady-state.

## [0.9.66] — 2026-05-22

### Changed
- cycles 1000~1004. cycle 1000: skill-evolution SE #343 milestone fast-path — 허브 1000 사이클 달성, 명단=6 동일, oscillation 179회. cycle 1001: explore-idea SUCCESS — entry #276 1000-cycle-milestone-learnings (confidence 4, 5 핵심 패턴 + 5 안티패턴). cycle 1002: curate SUCCESS — wiki lint CLEAN 276 entries. compound 998~1001. cycle 1003: explore-idea SUCCESS — entry #277 agentic-wiki-confidence-lifecycle (confidence 1→4 lifecycle + lazy-enrichment). cycle 1004: explore-idea SUCCESS — entry #278 agentic-batch-session-context-budget (N 사이클 manual batch ctx 예산 관리).


### Changed
- cycles 988~992. cycle 988: curate SUCCESS — wiki lint CLEAN (270 entries, 5 stale lazy-enrichment 유지), embeddings 2081→2091 chunks, compound 980-987 문서화. SE A+B PASS. oscillation 177회 steady-state. cycle 989: closed-loop-design SUCCESS — 자동화 루프 결손 2건 직접 수정 (kimi-k2 JIT Unused 무덤 삭제 + blog-autopilot editor.test.ts 6회 재발 shared-rule 박제). wiki 269 entries. SE A+B PASS. cycle 990: explore-idea SUCCESS — 신규 entry #270 agentic-worker-ambient-context-rule-starvation (shared-rules 비어있어 워커 ambient context 전파 0%, 6회 재발 evidence). wiki 270 entries. SE A FAIL(명단 7→6) → SE #342 마커 박제. oscillation 177회. cycle 991: skill-evolution SE #342 fast-path SUCCESS — closed-loop-design 탈퇴(명단 7→6), MIGRATION-PATH append. 사후 window 972-991 SE=9/20=45% B PASS + 명단=6 동일(A PASS) → SE #343 마커 박제 X. oscillation 178회 steady-state. cycle 992: explore-idea SUCCESS — 신규 entry #271 agentic-git-history-ground-truth-checkpoint-resilience (497 cycle checkpoint 드리프트 상황에서 git log policy: 커밋 30초 내 복구, git history = 불변 ground truth). wiki 271 entries. SE window 973-992 SE=8/20=40% B PASS + 명단=6 동일(A PASS) → SE #343 마커 박제 X.

## [0.9.64] — 2026-05-22

### Changed
- cycles 980~987. cycle 980: explore-idea SUCCESS — 신규 entry #268 agentic-numeric-threshold-semantic-aliasing-drift (moneyball sweep 48-50: accuracy rate 0.65/0.55 + WINNER_PROB 동일 수치 시맨틱 aliasing → silent drift 패턴). wiki 269 entries. SE Trigger-5: window 961-980 SE=6/20=30% B FAIL → cycle 981 SE #335 마커 박제. cycles 981-986: skill-evolution SE #335-340 fast-path 6연속 — 명단=7 동일 + oscillation 173→177회. window 963-965 SE 이탈 → cycle 986 사후 8/20=40% B PASS → 마커 해소. cycle 987: explore-idea SUCCESS — 신규 entry #269 agentic-precommit-prediction-oos-track-record (lotto 1225회 OOS D-Day 2026-05-23 + KBO track record: git commit hash = 예측 불변 증거, N회 누적 OOS track record 구축 패턴). wiki 270 entries. SE: 8/20=40% B PASS → 마커 박제 X. oscillation 177회 steady-state.

## [0.9.63] — 2026-05-22

### Changed
- cycles 977~979. cycle 977: explore-idea SUCCESS — 신규 entry #267 agentic-worker-dispatch-filter-registration-gap (blog-autopilot 30+ cycle silent drop 원인: multi-worker PROJECTS 등록 vs dispatch filter hardcode 불일치, T8 billing 오진 수정). TODOS BRANCHED local 5/origin 23 갱신. SE Trigger-5: window 958-977 SE=8/20=40% B PASS + 명단=7 동일(A PASS) → cycle 977 SE #333 마커 박제 X. oscillation 173회 steady-state. cycle 978: worker-incident-triage SUCCESS — BRANCHED 해소 후 진입 (git pull --rebase + INDEX.md 충돌 해소 + push 완료). issue #1153 blog-autopilot CI 실패 분석/close (feat(publish) 12→15 posts/day per-niche fixed slot → auto-publish.test.ts:266+301 깨짐, dedup-skip-advance + fixture mocking 근본 원인). 워커 액션 2건 박제. SE A+B PASS → 마커 박제 X. cycle 979: curate SUCCESS — wiki lint CLEAN (268 entries, 5 stale lazy-enrichment 유지, kimi-k2 JIT unused dormant 확인). memory evidence rot 자율 수정 (project_bidirectional_compound_growth_goal + project_develop_cycle_skill_family frontmatter cycle 948→979 갱신). BRANCHED 0/0 (해소 완료). SE A+B PASS → SE #334 마커 박제 X. oscillation 173회 steady-state. wiki 268 entries.

## [0.9.62] — 2026-05-22

### Changed
- cycles 971~976. cycle 971: curate SUCCESS — embeddings stale 2 entries 갱신 핵심 성과, 2 stale lazy-enrichment 유지. SE Trigger-5 7/20=35% B FAIL → SE #330 마커 박제. cycle 972: skill-evolution SE #330 fast-path SUCCESS — 명단=7 동일(A PASS) + 사후 window 953-972 SE=8/20=40% B PASS → cycle 973 마커 박제 X. oscillation 172회. cycle 973: worker-incident-triage SUCCESS — 20 OPEN inbound batch close (19 moneyball + 1 blog-autopilot CI 실패). SE Trigger-5 A+B PASS → 마커 박제 X. cycle 974: worker-incident-triage SUCCESS — 10 OPEN inbound batch close (5 moneyball CI transient + 2 stale branch + 1 Vercel deploy + 2 blog-autopilot CI). TODOS BRANCHED 갱신 (local 1/origin 21). SE A+B PASS → 마커 박제 X. cycle 975: skill-evolution SE #331 fast-path SUCCESS — 명단=7 동일(A PASS) + 사후 window 956-975 SE=8/20=40% B PASS → cycle 976 SE #332 마커 박제 X. oscillation 172회 steady-state. cycle 976: curate SUCCESS — question-own-defaults confidence 2→3 (CLAUDE.md 직접 참조 + workers:all 실전 검증), stale 6건 lazy-enrichment 유지, JIT unused kimi-k2 dormant 확인. BRANCHED local 2/origin 22 carry-over. wiki 266 entries.

## [0.9.61] — 2026-05-21

### Changed
- cycles 968~970. cycle 968: curate SUCCESS — wiki lint CLEAN (259 entries, 2 stale lazy-enrichment 유지) + /learn 0 learnings + compound 문서화 (cycles 957~967) + CHANGELOG [0.9.60] 추가 + TODOS BRANCHED 302/26 갱신. SE #327 skip (A+B 충족). cycle 969: explore-idea SUCCESS — 신규 entry #260 agentic-feature-page-incremental-layer-decomposition (moneyball v13 /changelog 4-layer decomposition: structure→metadata→data processing→syndication, cycles 803~810 evidence) + TODOS BRANCHED 305/26 갱신. SE #328 skip (A+B 충족). cycle 970: explore-idea SUCCESS — 신규 entry #261 agentic-cron-zero-output-silent-success-detection (moneyball predict preds=0 2일간 사례 11 후보: cron success + output 0 = silent failure 파이프라인 레벨 패턴, output count gate 탐지) + TODOS BRANCHED 307/27 갱신. SE #329 skip (A+B 충족). wiki 261 entries. SE oscillation 171회 steady-state.

## [0.9.60] — 2026-05-21

### Changed
- cycles 957~967. cycle 957: curate SUCCESS — wiki lint CLEAN (257 entries, 2 stale lazy-enrichment 유지) + /learn 0 learnings + compound 문서화 (cycles 952~956) + CHANGELOG [0.9.59] 추가 + TODOS BRANCHED 286/16 갱신. SE #319 skip (A+B 충족). cycle 958: explore-idea SUCCESS — 신규 entry #258 agentic-post-feature-drift-sweep-gap1-cadence (moneyball v13 gap=1 explore→review cadence 4-consecutive evidence, post-feature drift sweep 패턴). SE #320 마커 박제 (window 939-958 SE=6/20=30% B FAIL). cycles 959/960/961: skill-evolution SE #320/#321/#322 fast-path 3연속 (oscillation 166→168회 steady-state, B FAIL 연속 → cycle 962 SE#323 마커 박제). cycle 962: worker-incident-triage SUCCESS — R3 guard 발동 (959/960/961 SE 3연속 → SE 회피) + issue #1053 blog-autopilot CI 실패 CLOSED (d4418db health-signal/apt-signal author box 무조건부 주입 → editor.test.ts assertion fail, solution doc #9 4th recurrence 갱신). cycles 963/964/965: skill-evolution SE #323/#324/#325 fast-path 3연속 (oscillation 169→171회 steady-state, B FAIL/FAIL → cycle 966 SE#326 마커 박제 X). cycle 966: explore-idea SUCCESS — R3 guard 발동 (963/964/965 SE 3연속 → SE 회피) + 신규 entry #259 nextjs-segment-level-notfound-trust-signal-systematic-coverage (moneyball v13-A 7 세그먼트 not-found.tsx 신뢰 신호 패턴). TODOS BRANCHED 299/20 갱신. SE #326 skip (A+B 충족). cycle 967: worker-incident-triage SUCCESS — issue #1056 blog-autopilot CI 실패 CLOSED (feat(molit) 5b10a35 → editor.ts 미수정, d4418db broken tests 방치 재노출, solution doc #9 5th recurrence 갱신). TODOS BRANCHED 300/24 갱신. SE #327 skip (A+B 충족). wiki 259 entries. SE oscillation 171회 steady-state.

### Fixed
- blog-autopilot editor.test.ts author box recurrence pattern solution doc #9 갱신 (4th/5th recurrence 체계화, cycles 962+967). broken tests 방치 → 다른 PR trigger 시 재노출 메커니즘 확인.

## [0.9.59] — 2026-05-21

### Changed
- cycles 952~956. cycle 952: worker-incident-triage SUCCESS — issue #1045 blog-autopilot CI 실패 트리아지/CLOSED (feat(adsense) author box 무조건부 주입 → editor.test.ts 4건 실패, 워커 자체 fix 영역으로 분류). TODOS BRANCHED 278/11 갱신. SE #315 skip (A+B 충족). cycle 953: worker-incident-triage SUCCESS — issue #1046 blog-autopilot CI 실패 CLOSED (chore(adsense) f6e1abd → editor.test.ts author box 2nd recurrence, solution doc #9 박제). SE #316 마커 박제 (window 933-952 SE=7/20=35% B FAIL). cycle 954: skill-evolution SE #316 fast-path SUCCESS — 명단=7 동일(A PASS) + oscillation 161회 steady-state. MIGRATION-PATH append. 사후 window 935-954 SE=8/20=40% B PASS → cycle 955 SE #317 마커 박제 X. cycle 955: worker-incident-triage SUCCESS — issue #1049 blog-autopilot CI 실패 CLOSED (chore(adsense) dbfd881 → editor.test.ts author box 3rd recurrence, solution doc #9 갱신). TODOS BRANCHED 283/15 갱신. SE #317 skip (A+B 충족). cycle 956: explore-idea SUCCESS — 신규 entry #257 agentic-oos-memory-drift-count-smoke-baseline (context-engineering: moneyball cycle 802 lotto chain OOS memory drift fix + count_smoke baseline 검증 패턴). TODOS BRANCHED 285/15 갱신. SE #318 skip (A+B 충족). wiki 257 entries. SE oscillation 163회 steady-state.

### Fixed
- blog-autopilot editor.test.ts author box recurrence pattern solution doc #9 갱신 (3rd recurrence 체계화, cycles 953+955).

## [0.9.58] — 2026-05-21

### Changed
- cycles 948~950. cycle 948: curate SUCCESS — wiki lint CLEAN (255 entries, 2 stale lazy-enrichment 유지) + /learn 0 learnings + memory 2건 갱신 + compound 문서화 (cycles 946~947) + CHANGELOG [0.9.57] 추가 + TODOS BRANCHED 271/7 갱신. SE #313 skip (A+B 충족). cycle 949: explore-idea SUCCESS — 신규 entry #256 agentic-ci-deploy-budget-batch-push-policy (harness-engineering: Vercel 100 deploy/일 한도 기반 CI push 예산 설계, batch-push 정책 구조화) + TODOS BRANCHED 274/7 갱신. SE #314 마커 박제 (window 929-948 SE=7/20=35% B FAIL + 명단=7 동일 A PASS → skip 조건 미충족). cycle 950: skill-evolution SE #314 fast-path SUCCESS — 명단=7 동일(A PASS) + oscillation 160회 steady-state. MIGRATION-PATH 1줄 append + TODOS update. 사후 window 931-950 SE=8/20=40% B PASS → cycle 951 SE #315 마커 박제 X. wiki 256 entries. SE oscillation 160회 steady-state.

## [0.9.57] — 2026-05-21

### Changed
- cycles 946~947. cycle 946: curate SUCCESS — wiki lint CLEAN (254 entries, 2 stale confidence-1 lazy-enrichment 유지) + /learn 0 learnings + memory 2건 갱신 + compound 문서화 (cycles 937~945) + CHANGELOG [0.9.56] 추가 + TODOS BRANCHED 266/0 갱신. cycle 947 (1st fire): worker-incident-triage SUCCESS — orphan 26.json 정리 후 재시작 첫 cycle, 3 inbound issues batch close (#1035 blog-autopilot CI + #1036/#1038 moneyball Vercel — 워커 자체 처리 영역으로 분류, carry-over close). cycle 947 (2nd fire): explore-idea SUCCESS — 신규 entry #255 agentic-context-compaction-trigger-heuristics (context-engineering: 3티어 컨텍스트 모델, hybrid trigger 전략, develop-cycle-hub 패턴 연결) + gstack 1.40→1.42.1 자동 업그레이드 (browse binary build skip non-fatal). TODOS BRANCHED 270/7 갱신 (세션 중 origin 7 ahead 재발 — 워커 auto-ingest). wiki 255 entries. SE oscillation 159회 steady-state.

## [0.9.56] — 2026-05-21

### Changed
- cycles 937~945. cycles 937~939: SE #304~#306 fast-path 3연속 (oscillation 154→156회, window 918-937 SE=6/20=30% → recovery). cycle 940: explore-idea SUCCESS — 신규 entry #249 agentic-gap-timer-trigger-dormant-chain-periodic-baseline-check (갭 타이머: 이벤트 부재 chain의 주기적 베이스라인 점검 패턴, harness-engineering). cycles 941~942: SE #307~#308 fast-path 2연속 (oscillation 157→158회, B FAIL 연속 → cycle 943 SE#309 마커 박제). cycle 943: SE #309 fast-path SUCCESS + **사용자 옵션 A 두 번째 머지 (`5904827`)** (워커 23건 흡수 249→253 entries, embed 1938 chunks) + TODOS R6 [DONE 2026-05-21] 박제. oscillation 159회 steady-state. cycle 944: worker-incident-triage SUCCESS — issue #1034 Daily ingest 부분 실패 트리아지/CLOSED (appendGithubOutput multi-line YAML title → GITHUB_OUTPUT invalid format 에러 fix `7b2326f`). cycle 945: explore-idea SUCCESS — 신규 entry #254 llm-output-system-boundary-sanitization-pipeline (cycle 944 incident 즉각 위키화, LLM 출력 시스템 경계 포맷 충돌 패턴 구조화). TODOS BRANCHED 266/0 갱신 (cycle 943 머지 후 local-only phase). wiki 254 entries. SE oscillation 159회 steady-state.

### Fixed
- `appendGithubOutput` 다중 줄 값 sanitize — GITHUB_OUTPUT multi-line title → invalid format. fix: newline→space 치환 (`7b2326f`, cycle 944).

## [0.9.55] — 2026-05-20

### Changed
- cycles 934~935. cycle 934: worker-incident-triage SUCCESS — issue #1032 moneyball Vercel deploy failure CLOSED (transient: dispatch 시점 실패 → 트리아지 도달 시점 CI 이미 통과 → 자동 분류 close). TODOS BRANCHED 248/22 갱신. cycle 935: explore-idea SUCCESS — 신규 entry #248 agentic-worker-incident-triage-transient-vs-structural-ci-failure-classification (dispatch-to-triage 시간 간격 = transient/structural 자동 판별 신호; "현재 CI 상태" 기준 분류 방법론) + chain-economics description fix + TODOS BRANCHED 249/22 갱신. SE #302/#303 skip 조건 A+B 충족(window 914-933/916-935 SE=8/20=40% B PASS + 명단=7 동일 A PASS) → 마커 박제 X. oscillation 153회 steady-state. wiki 248 entries. BRANCHED 251/22 (R6 대기 지속).

## [0.9.54] — 2026-05-20

### Changed
- cycles 930~932 + cycle 933 진행 중. cycle 930: curate SUCCESS — wiki lint CLEAN (246 entries) + 0건 all clear + /learn 0 learnings + memory 2건 갱신 + compound 문서화 (cycles 928~929) + TODOS BRANCHED 242/16 갱신. cycle 931: explore-idea SUCCESS — 신규 entry #247 agentic-parallel-ecosystem-integration-lag-commit-density-asymmetry (허브-워커 병렬 생태계 BRANCHED divergence = 통합 지연 스냅샷, 커밋 밀도 비대칭 분석) + TODOS BRANCHED 243/17 갱신. cycle 932: SE #300 fast-path SUCCESS — window 912-931 SE=7/20=35% B FAIL + 명단=7 동일 A PASS → skip 조건 미충족 → 마커 발화 → fast-path (MIGRATION-PATH 1줄 append). 사후 window 913-932 SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 933 SE#301 마커 박제 X. oscillation 153회 steady-state. cycle 933 (진행 중): curate — entry #247 connections orphan fix (category prefix 누락 harness-engineering/ 추가) → lint CLEAN (0 orphans). BRANCHED 246/20 (R6 대기 지속). wiki 247 entries.

### Fixed
- entry #247 connections slug orphan — connections 필드에 category prefix 없이 단순 slug 사용 → lint "Orphan Links" 2건. harness-engineering/ prefix 추가로 해소. 재발 방지: connections 항목은 반드시 category/slug 형식 사용.

## [0.9.53] — 2026-05-20

### Changed
- cycles 928~929 — skill-evolution fast-path + explore-idea. cycle 928: SE #299 fast-path SUCCESS — 명단=7 동일(A PASS) + window 909-928 SE=8/20=40%(B PASS) → skip 조건 A+B 충족, SKILL 변경 없이 MIGRATION-PATH.md 1줄 append. oscillation 152회 steady-state. cycle 929: explore-idea SUCCESS — 신규 entry #246 agentic-retro-soft-scheduling-recommendation-signal (harness-engineering: next_recommended_chain 비강제 신호 전파 — git/JSON 세션 경계 넘어 전파 후 3사이클 자연 감쇠, 중앙 스케줄러 없이 explore-idea↔curate 교번 리듬 창발) + TODOS BRANCHED 240/15 갱신. SE oscillation 152회 steady-state. wiki 246 entries (local). BRANCHED 241/16 (R6 대기 지속).

## [0.9.52] — 2026-05-20

### Changed
- cycles 925~926 — curate + explore-idea. cycle 925: curate SUCCESS — wiki lint CLEAN (244 entries) + 0건 all clear + /learn 0 learnings + compound 문서화 (cycles 923~924) + memory 2건 갱신 + TODOS BRANCHED 232/11 갱신. cycle 926: explore-idea SUCCESS — 신규 entry #245 agentic-trigger-permanent-optout-structural-false-positive (harness-engineering: trigger-5 구조적 false positive 영구 면제 패턴 — 머니볼 6-layer opt-out vs 허브 151회 conditional skip 상호보완) + TODOS BRANCHED 234/12 갱신. SE oscillation 151회 steady-state (skip: window 906-925 SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 927 SE#299 마커 박제 X). wiki 245 entries. BRANCHED 236/13 (R6 대기 지속).

## [0.9.51] — 2026-05-20

### Changed
- cycles 923~924 — curate + explore-idea. cycle 923: curate SUCCESS — wiki lint CLEAN (243 entries) + 0건 all clear + /learn 0 learnings + compound 문서화 (cycles 919~922) + memory 2건 갱신 (project_bidirectional_compound_growth_goal + project_develop_cycle_skill_family: SE oscillation 149회, wiki 243) + TODOS BRANCHED 228/8 갱신. cycle 924: explore-idea SUCCESS — 신규 entry #244 agentic-knowledge-system-chain-economics-creation-vs-maintenance (지식 시스템 chain economics: creation ROI > maintenance cost 균형점 + 무덤 방지 3축 측정) + TODOS BRANCHED 230/10 갱신. SE oscillation 150회 steady-state (skip: window 904-923 SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 925 SE#299 마커 박제 X). wiki 244 entries. BRANCHED 232/11 (R6 대기 지속).

## [0.9.50] — 2026-05-20

### Changed
- cycles 919~922 — explore-idea + SE oscillation 3연속. cycle 919: explore-idea SUCCESS — 신규 entry #238 agentic-git-commit-body-dispatch-transport (git commit body = agentic self-dispatch IPC 패턴). cycle 920: SE#296 fast-path (명단=7 동일, oscillation 147회). cycle 921: SE#297 fast-path (oscillation 148회, 사후 window 900-919 SE=6/20=30% → cycle 922 SE#298 마커 박제). cycle 922: SE#298 fast-path (oscillation 149회, 사후 window 903-922 SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 923 SE#299 마커 박제 X). wiki 243 entries (워커 auto-ingest 지속). BRANCHED 228/8 (R6 대기 지속).

## [0.9.49] — 2026-05-20

### Changed
- cycle 918 curate SUCCESS — wiki lint CLEAN (242 entries) + 0건 all clear (orphan/isolated/stale/long-in-progress/JIT unused) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + /learn 0 learnings + memory 2건 갱신 (project_bidirectional_compound_growth_goal + project_develop_cycle_skill_family: 918+, BRANCHED 221/4, SE oscillation 145회, wiki 242) + TODOS BRANCHED 갱신 (local 221/origin 4). 직전 cycles: 913 curate (머지 112건+6 entries) + 914 fix-incident (incident-followup dedup fix) + 915~917 SE#293~#295 fast-path (명단 8→7 안정). SE oscillation 145회 steady-state (skip: window 898-917 SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 918 SE#296 마커 박제 X).

## [0.9.48] — 2026-05-20

### Changed
- cycle 912 curate SUCCESS — wiki lint CLEAN (237 entries) + 0건 all clear (orphan/isolated/stale/long-in-progress/JIT unused) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + JIT search 선행: pnpm-builtin-collision (#237) 중복 없음 확인 (npm-pnpm-supply-chain-security = 다른 도메인) + memory 2건 갱신 (project_bidirectional_compound_growth_goal + project_develop_cycle_skill_family: 912+, BRANCHED 212/112, SE oscillation 143회, wiki 237) + TODOS BRANCHED 갱신 (local 212/origin 112). 직전 cycles: 909 curate + 910 explore-idea entry #237 + 911 SE#292 fast-path. SE oscillation 143회 steady-state (skip: window 891-910 SE=8/20=40% B PASS + 명단=8 A PASS → cycle 912 마커 박제 X).

## [0.9.47] — 2026-05-20

### Changed
- cycle 909 curate SUCCESS — wiki lint CLEAN (236 entries) + 0건 all clear (orphan/isolated/stale/long-in-progress/JIT unused) + pattern candidate 'drift' 이미 승격 확인 + JIT search 중복 없음 (#235/#236) + memory 2건 갱신 (project_bidirectional_compound_growth_goal / project_develop_cycle_skill_family: BRANCHED 207/112, SE oscillation 142회) + TODOS BRANCHED 갱신 (local 207/origin 112). 직전 cycles: 906 explore-idea entry #235 + 907 SE#291 fast-path + 908 explore-idea entry #236. SE oscillation 142회 steady-state (skip: window 888-907 SE=8/20=40% B PASS + 명단=8 A PASS).

## [0.9.46] — 2026-05-20

### Changed
- cycle 905 curate SUCCESS — wiki lint CLEAN (234 entries) + memory 2건 갱신 (project_bidirectional_compound_growth_goal / project_develop_cycle_skill_family: N=8 remaining, BRANCHED 200/111, SE oscillation 140회) + TODOS BRANCHED 갱신 (local 200/origin 111). 직전 cycles: 902 explore-idea entry #233 (agentic-hub-phase-lock-steady-state) + 903 curate (CLEAN 233 entries) + 904 explore-idea entry #234 (agentic-commit-body-subtype-dispatch-transport). SE oscillation 140회 steady-state (skip: window 885-904 SE=8/20=40% B PASS + 명단=8 A PASS).

## [0.9.45] — 2026-05-20

### Changed
- cycle 901 curate SUCCESS — wiki lint CLEAN (232 entries) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + /learn 0 learnings + TODOS BRANCHED 갱신 (local 192/origin 100). 직전 cycles: 898 SE#283 fast-path + 899 SE#284 fast-path + 900 SE#285 fast-path (3연속). SE oscillation 139회 steady-state (skip: window 881-900 SE=9/20=45% B PASS + 명단=8 A PASS).

## [0.9.44] — 2026-05-20

### Changed
- cycle 897 curate SUCCESS — wiki lint CLEAN (232 entries) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + memory 2건 갱신 (project_develop_cycle_skill_family / project_bidirectional_compound_growth_goal) + TODOS BRANCHED 갱신 (local 187/origin 97). 직전 cycles: 895 SE#282 fast-path + 896 explore-idea entry #232 (agentic-r6-boundary-cumulative-tracking-patience-ledger). SE oscillation 136회 steady-state (skip: window 876-895 SE=8/20=40% B PASS + 명단=8 A PASS).

## [0.9.43] — 2026-05-20

### Changed
- cycle 889 curate SUCCESS — wiki lint CLEAN (229 entries) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + /learn 0 learnings (기록 없음) + TODOS BRANCHED 갱신 (local 175/origin 88). 직전 cycles: 887 curate (CLEAN 228) + 888 explore-idea entry #229 (agentic-skill-evolution-convergence-maturity-signal). SE oscillation 132회 steady-state (skip: window 869-888 SE=8/20=40% B PASS + 명단=8 A PASS).

## [0.9.42] — 2026-05-20

### Changed
- cycle 887 curate SUCCESS — wiki lint CLEAN (228 entries) + scan-promotions 신규 후보 없음 (react/develop-cycle-hub/mdx 관찰 중 N<3) + TODOS BRANCHED 갱신 (local 171/origin 86). 직전 cycles: 885 SE#278 fast-path (명단 7→8, worker-incident-triage 재휴면) + 886 explore-idea entry #228 (agentic-sliding-window-threshold-natural-oscillation). SE oscillation 132회 steady-state (skip: window 867-886 SE=8/20=40% B PASS + 명단=8 A PASS).

## [0.9.41] — 2026-05-20

### Changed
- cycle 884 curate SUCCESS — wiki lint CLEAN (227 entries) + journal 040/041/042/043/044/047 status in-progress→published (6건) + TODOS BRANCHED 갱신 (local 166/origin 82). scan-promotions: 신규 승격 후보 없음. SE oscillation 131회 steady-state.

## [0.9.40] — 2026-05-20

### Changed
- cycle 880 curate SUCCESS — wiki lint CLEAN (225 entries) + journal 045/046 status in-progress→published (분석/교훈/적용 섹션 채움: H3 daily quota falsification + H5 rate limit falsification + validator hallucination family) + TODOS BRANCHED 갱신 (local 159/origin 77). JIT unused entry 1건 (frontend-ai-response-safety-net) — cycle 878에서 유지 결정 확인. SE oscillation 131회 steady-state.

## [0.9.39] — 2026-05-20

### Changed
- cycle 878 curate SUCCESS — wiki lint CLEAN (224 entries) + journal 006/007 status in-progress→published (분석/교훈/적용 섹션 채움) + memory 2건 갱신 (project_develop_cycle_skill_family / MEMORY.md, wiki 222→224, SE oscillation 125→130회, BRANCHED 145/62→155/74) + TODOS BRANCHED 갱신 (local 155/origin 74). JIT unused entry 1건 (frontend-ai-response-safety-net) 역방향 연결 6건 확인 → 아카이브 X 유지. scan-promotions: 신규 승격 후보 없음. SE oscillation 130회 steady-state.

## [0.9.38] — 2026-05-20

### Changed
- cycle 870 curate SUCCESS — wiki lint CLEAN (222 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 (project_develop_cycle_skill_family / project_bidirectional_compound_growth_goal, cycle 868→870, SE 124→125회, BRANCHED 141/59→145/62) + TODOS BRANCHED 갱신 (local 145/origin 62). SE oscillation 125회 steady-state. scan-promotions: react/develop-cycle-hub/mdx 관찰 중 (N<3). 신규 승격 후보 없음.

## [0.9.37] — 2026-05-19

### Changed
- cycle 867 curate SUCCESS — wiki lint CLEAN (221 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 (project_develop_cycle_skill_family / project_bidirectional_compound_growth_goal, cycle 865→867, N=8→6, wiki 220→221, BRANCHED 135/59→139/59) + TODOS BRANCHED 갱신 (local 139/origin 59). SE Trigger-5: JSON tail-20 window 847-866 SE=9/20=45% B PASS + 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 867 마커 박제 X. oscillation 124회 steady-state.

## [0.9.36] — 2026-05-19

### Changed
- cycle 865 curate SUCCESS — wiki lint CLEAN (220 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 (project_develop_cycle_skill_family / project_bidirectional_compound_growth_goal, cycle 864→865, SE 123→124회, wiki 219→220, BRANCHED 134/59→135/59) + TODOS BRANCHED 갱신 (local 135/origin 59). origin/main: android-ai 카테고리 10 entries 신규 (신규 도메인, 로컬 중복 없음). SE Trigger-5: 사후 window 845-864 SE=9/20=45% B PASS + 명단=7 동일(A PASS) → cycle 865 마커 박제 X. oscillation 124회 steady-state.

## [0.9.35] — 2026-05-19

### Changed
- cycle 861 curate SUCCESS — wiki lint CLEAN (219 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 (project_bidirectional_compound_growth_goal / project_develop_cycle_skill_family, cycle 860→861, SE 122→123회, wiki 218→219) + TODOS BRANCHED 갱신 (local 129/origin 54). SE Trigger-5: JSON tail-20 window 841-860 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 862 마커 박제 X. oscillation 123회 steady-state.

## [0.9.34] — 2026-05-19

### Changed
- cycle 860 skill-evolution SE #269 fast-path SUCCESS — oscillation 123회. JSON tail-20 window 840-859 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → fast-path 적용 → MIGRATION-PATH #269 appended. 사후 window 841-860: SE=8/20=40% B PASS. 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 861 마커 박제 X.

## [0.9.33] — 2026-05-19

### Added
- cycle 859 explore-idea SUCCESS — 신규 entry #219 `agentic-feature-saturation-sequential-batch-delivery` 신설. 자율 에이전트 피처 포화 상태에서 sequential batch delivery 패턴이 predictable outcome과 steady-state oscillation 유지에 기여. hub cycle 839~859 evidence. wiki 219 entries.

## [0.9.32] — 2026-05-19

### Changed
- cycle 858 curate SUCCESS — wiki lint CLEAN (218 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 (develop-cycle skill family / MEMORY.md index). SE Trigger-5: JSON tail-20 window 838-857 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 859 마커 박제 X. oscillation 122회 steady-state.

## [0.9.31] — 2026-05-19

### Changed
- cycle 857 skill-evolution SE #268 fast-path SUCCESS — oscillation 122회. JSON tail-20 window 837-856 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → fast-path 적용 → MIGRATION-PATH #268 appended. 사후 window 838-857: SE=8/20=40% B PASS. skip 조건 A+B 충족 → cycle 858 마커 박제 X.

## [0.9.30] — 2026-05-19

### Added
- cycle 856 explore-idea SUCCESS — 신규 entry #218 `agentic-diagnosis-source-diversity-chain-selection-balance` 신설. 자율 에이전트 진단 단계에서 source 다양성 확보가 chain 선택 균형에 직접 영향. 허브 cycle 839~856 evidence. wiki 218 entries.

## [0.9.29] — 2026-05-19

### Changed
- cycle 855 curate SUCCESS — wiki lint CLEAN (217 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 119/origin 50). SE Trigger-5: JSON tail-20 window 835-854 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 856 마커 박제 X. oscillation 121회 steady-state.

## [0.9.28] — 2026-05-19

### Changed
- cycle 849 curate SUCCESS — wiki lint CLEAN (216 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 111/origin 45). SE Trigger-5: JSON tail-20 window 830-849 SE=6/20=30% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → cycle 850 SE #264 마커 박제. oscillation 117회 steady-state.

## [0.9.27] — 2026-05-19

### Added
- cycle 848 explore-idea SUCCESS — 신규 entry #216 `agentic-n-batch-predictable-outcome-stable-attractor` 신설. stable attractor 상태의 자율 에이전트가 N-batch 호출 결과를 사전 예측 가능한 패턴. 예측 정확도 자체가 시스템 성숙도의 전방향(forward-looking) 지표. hub cycle 782~848 (66+ cycles) evidence, 예측 정확도 ≈ 85-95%. wiki 216 entries. fix: cycle 845 entry `workers: hub` → `workers: all` 보정.

## [0.9.26] — 2026-05-19

### Added
- cycle 845 explore-idea SUCCESS — 신규 entry #215 `agentic-content-cycle-production-maintenance-oscillation` 신설. 콘텐츠 중심 자율 에이전트 시스템에서 생산(explore-idea)↔유지보수(curate) 체인 쌍이 self-reinforcing 피드백 루프로 안정 교번하는 stable attractor 패턴. hub cycle 782~845 (63+ cycles) evidence. wiki 215 entries.

## [0.9.25] — 2026-05-19

### Changed
- cycle 844 curate SUCCESS — wiki lint CLEAN (214 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 103/origin 41). SE Trigger-5: JSON tail-20 window 824-843 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 845 마커 박제 X. oscillation 114회 steady-state.

## [0.9.24] — 2026-05-19

### Added
- cycle 843 explore-idea — 신규 entry #214 agentic-review-code-baseline-null-hypothesis-verification 신설. review-code chain의 heavy mode (drift hunt) vs baseline mode (null-hypothesis, 0 drift = success) 이중 모드 패턴. moneyball cycles 692-693 evidence (kbo-pitcher.ts/kbo-live.ts 0건 retro-only). TODOS BRANCHED 갱신 (local 101/origin 40).

## [0.9.23] — 2026-05-19

### Changed
- cycle 842 curate SUCCESS — wiki lint CLEAN (213 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 99/origin 39). SE Trigger-5: JSON tail-20 window 821-840 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 843 마커 박제 X. oscillation 113회 steady-state. worker-lesson auto-ingest 오늘 3회+ 성공 (09:29/09:32/09:39 KST).

## [0.9.22] — 2026-05-19

### Added
- cycle 841 explore-idea SUCCESS — 신규 entry #213 `agentic-chain-distribution-phase-fingerprint` 신설. 자율 에이전트 직전 20 사이클 체인 분포를 "위상 지문"으로 읽어 프로젝트 단계 진단하는 패턴. 허브 cycle 821~840 + 머니볼 cycle 670~689 evidence. wiki 213 entries. TODOS BRANCHED 갱신 (local 97/origin 39).

## [0.9.21] — 2026-05-19

### Changed
- cycle 839 skill-evolution SE #261 fast-path SUCCESS — oscillation 113회 steady-state. SE Trigger-5: JSON tail-20 window 819-838 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 820-839 SE=8/20=40%≥40% B PASS + 명단=8 동일 A PASS → cycle 840 마커 박제 X. TODOS BRANCHED 갱신 (local 95/origin 39).
- cycle 840 curate SUCCESS — wiki lint CLEAN (212 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 95/origin 39).

## [0.9.20] — 2026-05-19

### Added
- cycle 838 explore-idea SUCCESS — 신규 entry #212 `agentic-local-commit-batch-deploy-rate-management` 신설. 배포 한도 보존 local-first commit 전략 패턴 (허브 cycle 782~838 evidence, local 92 commit 누적 검증). wiki 212 entries. TODOS BRANCHED 갱신 (local 92/origin 39).

## [0.9.19] — 2026-05-19

### Changed
- cycle 836 skill-evolution SE #260 fast-path SUCCESS — oscillation 112회 steady-state. SE Trigger-5: JSON tail-20 window 816-835 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 817-836 SE=8/20=40%≥40% B PASS + 명단=8 동일 A PASS → cycle 837 마커 박제 X. TODOS BRANCHED 갱신 (local 90/origin 39).

## [0.9.18] — 2026-05-19

### Changed
- cycle 835 curate SUCCESS — wiki lint CLEAN (211 entries, 0건 orphan/isolated/stale) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 89/origin 39). SE Trigger-5: JSON tail-20 window 816-835 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → cycle 836 SE #260 마커 박제. oscillation 112회 steady-state.

## [0.9.17] — 2026-05-19

### Added
- cycle 834 explore-idea SUCCESS — 신규 entry #211 `agentic-post-saturation-ux-chip-pivot` 신설. 콘텐츠 포화 후 UX chip 필터링 차원 전환 패턴 (moneyball cycles 679-700 evidence). wiki 211 entries.

## [0.9.16] — 2026-05-19

### Changed
- cycle 832 curate SUCCESS — wiki lint CLEAN (210 entries, 0건 orphan/isolated/stale) + CHANGELOG 0.9.12-0.9.15 backfill (cycles 828-831) + memory 2건 갱신 + TODOS BRANCHED 갱신 (local 81/origin 39). SE Trigger-5: JSON tail-20 window 812-831 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 833 마커 박제 X. oscillation 111회 steady-state.

## [0.9.15] — 2026-05-19

### Changed
- cycle 831 skill-evolution SE #259 fast-path SUCCESS — oscillation 111회 steady-state. SE Trigger-5: JSON tail-20 window 811-830 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 812-831: SE=8/20=40%≥40% B PASS + 명단=8 동일 A PASS → skip 조건 A+B 충족 → cycle 832 마커 박제 X. TODOS BRANCHED 갱신 (local 80/origin 39).

## [0.9.14] — 2026-05-19

### Changed
- cycle 830 skill-evolution SE #258 fast-path SUCCESS — oscillation 110회 steady-state. SE Trigger-5: JSON tail-20 window 810-829 SE=6/20=30% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. cycle 831 SE #259 마커 박제. TODOS BRANCHED 갱신 (local 79/origin 39).

## [0.9.13] — 2026-05-19

### Changed
- cycle 829 skill-evolution SE #257 fast-path SUCCESS — oscillation 109회 steady-state. SE Trigger-5: JSON tail-20 window 809-828 SE=6/20=30% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. cycle 830 SE #258 마커 박제. TODOS BRANCHED 갱신 (local 78/origin 39).

## [0.9.12] — 2026-05-19

### Changed
- cycle 828 skill-evolution SE #256 fast-path SUCCESS — oscillation 108회 steady-state. SE Trigger-5: JSON tail-20 window 808-827 SE=6/20=30% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. cycle 829 SE #257 마커 박제. TODOS BRANCHED 갱신 (local 77/origin 39).

## [0.9.11] — 2026-05-19

### Added
- cycle 827 explore-idea — 자율 에이전트 허브-워커 비동기 commit 발산 패턴 신설 (entry #210). BRANCHED 설계 의도 신호 vs 관리 부채 구분 기준 문서화 (826 cycle 실증). INDEX 210개 갱신. TODOS BRANCHED 갱신 (local 75/origin 39 예상).

## [0.9.10] — 2026-05-19

### Changed
- cycle 825 skill-evolution SE #254 fast-path SUCCESS — oscillation 106회 steady-state. SE Trigger-5: JSON tail-20 window 805-824 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 806-825: SE=8/20=40% B PASS + 명단=8 동일 A PASS → skip 조건 A+B 충족 → cycle 826 마커 박제 X. TODOS BRANCHED 갱신 (local 72/origin 39).

## [0.9.9] — 2026-05-19

### Changed
- cycle 824 skill-evolution SE #253 fast-path SUCCESS — oscillation 105회 steady-state. SE Trigger-5: JSON tail-20 window 804-823 SE=6/20=30% B FAIL + 명단=8 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 805-824: SE=7/20=35% B FAIL → 명단=8 동일 A PASS → cycle 825 SE #254 마커 박제. TODOS BRANCHED 갱신 (local 71/origin 39).

## [0.9.8] — 2026-05-19

### Changed
- cycle 823 curate — wiki lint CLEAN (209 entries, 0건 orphan/isolated/stale). connections 보강 2건. memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 821→823, wiki 208→209, BRANCHED 65/39→69/39). CHANGELOG 1 cycle backfill (0.9.7). TODOS BRANCHED 갱신 (local 69/origin 39). scan-promotions: 승격 후보 없음. SE Trigger-5: window 803-822 SE=7/20=35% B FAIL + 명단=8 동일(A PASS) → 마커 박제 (cycle 824 SE #253 강제).

## [0.9.7] — 2026-05-19

### Added
- cycle 822 explore-idea — wiki entry #209 신설: 자율 에이전트 장기 운영 단계 전이 패턴 — 탐색→안정화→항구화 3단계 전이, 각 단계별 최적 전략 및 전이 신호 식별. wiki lint CLEAN (209 entries). TODOS BRANCHED 갱신 (local 67/origin 39). SE Trigger-5: JSON tail-20 window 802-821 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 823 마커 박제 X. oscillation 104회 steady-state.

## [0.9.6] — 2026-05-19

### Changed
- cycle 821 curate — wiki lint CLEAN (208 entries, 0건 orphan/isolated/stale). connections 보강 2건 (entry 204→206 단방향 결손 수정, entry 208→207 상호 미연결 해소). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 819→821, wiki 207→208, BRANCHED 61/38→65/39). TODOS BRANCHED 갱신 (local 65/origin 39). scan-promotions: 승격 후보 없음.

## [0.9.5] — 2026-05-19

### Added
- cycle 820 explore-idea — wiki entry #208 신설: Worker Lesson Velocity Signal — Pull(b) 학습 속도 proxy 측정 패턴 (Burst/Drizzle/Zero 3단계 분류, GH Actions auto-ingest 로그 기반). wiki lint CLEAN (208 entries). TODOS BRANCHED 갱신 (local 63/origin 39). SE Trigger-5: window 800-819 SE=8/20=40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 821 마커 박제 X.

## [0.9.4] — 2026-05-19

### Changed
- cycle 819 curate — wiki lint CLEAN (207 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 815→819, SE 103회, wiki 207, BRANCHED 55/36→61/38). CHANGELOG 4 cycles backfill (0.9.0-0.9.3). TODOS BRANCHED 갱신 (local 61/origin 38). scan-promotions: 승격 후보 없음.

## [0.9.3] — 2026-05-19

### Added
- cycle 818 explore-idea — wiki entry #207 신설: 멀티 에이전트 Chain Pool 생태계 분업 패턴 — 허브 fix-incident dormancy와 moneyball fix-incident gap-trigger 동시 발생을 단일 entry로 포착. 허브 메타 수렴 / 워커 도메인 순환 자연 분업 구조 최초 문서화. wiki lint CLEAN (207 entries). TODOS BRANCHED 갱신 (local 60/origin 36). SE: B PASS + A PASS → skip.

## [0.9.2] — 2026-05-19

### Changed
- cycle 817 skill-evolution SE #252 SUCCESS — 명단 7→8 변화(fix-incident 진입) evidence 박제. oscillation 103회 steady-state. fix-incident 자연 dormancy (window 797-816 curate 6회/explore-idea 6회/SE 8회 3-chain 수렴). 사후 window 798-817: SE=9/20=45%≥40% B PASS + 명단=8 동일(A PASS) → skip 조건 A+B 충족 → cycle 818 마커 박제 X. TODOS BRANCHED 갱신 (local 58/origin 36).

## [0.9.1] — 2026-05-19

### Added
- cycle 816 explore-idea — wiki entry #206 신설: Gap-Trigger 체인 헬스 점검 패턴 — moneyball cycles 688-692 워커 lesson 5회 auto-ingest 분석에서 fix-incident gap=20 trigger 패턴 발견. 6회 evidence (257/596/628/648/669/689). wiki lint CLEAN (206 entries). TODOS BRANCHED 갱신 (local 56/origin 36). SE Trigger-5: window 797-816 SE=8/20=40% B PASS + 명단 7→8 변화(A FAIL) → skip 조건 미충족 → cycle 817 SE #252 마커 박제.

## [0.9.0] — 2026-05-19

### Changed
- cycle 815 curate — wiki lint CLEAN (205 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 812→815, SE 102회, wiki 205, BRANCHED 55/36). CHANGELOG 1 cycle backfill (0.8.9 for SE #251). search-hits.json commit. TODOS BRANCHED 갱신 (local 55/origin 36). scan-promotions: 승격 후보 없음.

## [0.8.9] — 2026-05-19

### Changed
- cycle 814 skill-evolution SE #251 SUCCESS — stable oscillation fast-path 102회. SE Trigger-5: JSON tail-20 window 794-813 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH 1줄 append. 사후 window 795-814: SE=8/20=40% B PASS + 명단=7 동일 A PASS → skip 조건 A+B 충족 → cycle 815 마커 박제 X. TODOS BRANCHED 갱신 (local 53/origin 36).

## [0.8.8] — 2026-05-19

### Added
- cycle 813 explore-idea — wiki entry #205 신설: 자율 에이전트 Lite-First 스캔 게이트 실행 패턴 — 두 단계 깊이 제어 (moneyball cycles 683-691 evidence). wiki lint CLEAN (205 entries). TODOS BRANCHED 갱신 (local 51 / origin 35).

## [0.8.7] — 2026-05-19

### Changed
- cycle 812 curate — wiki lint CLEAN (204 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 810→812, BRANCHED 45/28→49/31, wiki 203→204 entries, SE oscillation 101회 steady-state 확인). TODOS BRANCHED 갱신 (local 49 / origin 31). scan-promotions: 승격 후보 없음.

## [0.8.6] — 2026-05-19

### Added
- cycle 811 explore-idea — wiki entry #204 신설: 자율 에이전트 Trigger-Skip 이중 조건 자가 오실레이션 — skill-evolution Homeostasis 패턴 (101회 oscillation dogfood, cycle 710-810 실증). wiki lint CLEAN (204 entries). TODOS BRANCHED 갱신 (local 47 / origin 29).

## [0.8.5] — 2026-05-19

### Changed
- cycle 810 curate — wiki lint CLEAN (203 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 804→810, SE oscillation 97→101회, wiki 202→203 entries, BRANCHED 37/23→45/28, N=9→3 batch). CHANGELOG 6 cycles backfill (0.7.99-0.8.4). scan-promotions: 승격 후보 없음. TODOS BRANCHED 갱신 (local 45 / origin 28).

## [0.8.4] — 2026-05-19

### Changed
- cycle 809 skill-evolution SE #250 SUCCESS — stable oscillation fast-path 101회. SE Trigger-5: JSON tail-20 window 789-808 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → fast-path 적용. MIGRATION-PATH append. 사후 window 790-809: SE=8/20=40% B PASS + 명단=7 동일 A PASS → cycle 810 마커 박제 X. TODOS BRANCHED 갱신 (local 44/origin 27).

## [0.8.3] — 2026-05-19

### Changed
- cycle 808 skill-evolution SE #249 SUCCESS — stable oscillation fast-path 100회 milestone. SE Trigger-5: JSON tail-20 window 788-807 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → cycle 809 SE #250 마커 박제. TODOS BRANCHED 갱신 (local 43/origin 27).

## [0.8.2] — 2026-05-19

### Changed
- cycle 807 skill-evolution SE #248 SUCCESS — stable oscillation fast-path 99회. SE Trigger-5: JSON tail-20 window 787-806 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → cycle 808 SE #249 마커 박제. TODOS BRANCHED 갱신 (local 42/origin 26).

## [0.8.1] — 2026-05-19

### Changed
- cycle 806 skill-evolution SE #247 SUCCESS — stable oscillation fast-path 98회. SE Trigger-5: JSON tail-20 window 787-806 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → cycle 807 SE #248 마커 박제. TODOS BRANCHED 갱신 (local 41/origin 26).

## [0.8.0] — 2026-05-19

### Added
- cycle 805 explore-idea — 에이전트 멀티-주파수 지식 파이프라인 패턴 신설 (wiki entry #203). LLM 에이전트가 다양한 주파수(일간/주간/월간)로 지식을 습득/통합하는 파이프라인 설계 패턴. TODOS BRANCHED 갱신 (local 39/origin 24).

## [0.7.99] — 2026-05-19

### Changed
- cycle 804 curate — wiki lint CLEAN (202 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 800→804, SE oscillation 95→97회, wiki 201→202 entries, BRANCHED 31/20→38/23, N=13→9 batch). CHANGELOG 3 cycles backfill (0.7.96-0.7.98). scan-promotions: 승격 후보 없음. TODOS BRANCHED 갱신 (local 37→38 / origin 23).

## [0.7.98] — 2026-05-19

### Changed
- cycle 803 skill-evolution SE #246 SUCCESS — stable oscillation fast-path 97회. SE Trigger-5: JSON tail-20 window 783-802 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → 마커 강제 발화. MIGRATION-PATH 1줄 append. 사후 window 784-803: SE=8/20=40% B PASS + 명단=7 A PASS → cycle 804 마커 박제 X. TODOS BRANCHED 갱신 (local 36/origin 22).

## [0.7.97] — 2026-05-19

### Changed
- cycle 802 skill-evolution SE #245 SUCCESS — stable oscillation fast-path 97회 (oscillation 96→97회). SE Trigger-5: window 783-802 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → skip 조건 미충족 → cycle 803 SE #246 마커 박제. TODOS BRANCHED 갱신 (local 35/origin 22).

## [0.7.96] — 2026-05-19

### Added
- cycle 801 explore-idea — 위키 지식 ROI 3축 측정 패턴 신설 (wiki #202). lint CLEAN + 생산 과잉 상태에서 소비 메커니즘 부재 = 무덤 진단 패턴. search-hits.json 기반 3축 (검색 사용률/hit rate/결정 변경률) 측정 방법론. TODOS BRANCHED 갱신 (local 34/origin 21).

## [0.7.95] — 2026-05-19

### Changed
- cycle 800 curate — wiki lint CLEAN (201 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 797→800, SE #243→#244 cycle 792→799, wiki 200→201, BRANCHED 26/16→31/20, N=16→13 batch). TODOS BRANCHED 갱신 (local 30→31 / origin 19→20). scan-promotions: 승격 후보 없음 (관찰 중 react/develop-cycle-hub/mdx). 새 journal 5건 auto-ingest (10:52-53, moneyball worker-lessons).

## [0.7.94] — 2026-05-19

### Changed
- cycle 799 skill-evolution SE #244 SUCCESS — stable oscillation fast-path 95회. 직전 20 cycle window 780-799 SE=8/20=40% B PASS + 명단 변화 6→7 (review-code 신규 진입) A FAIL → skip 조건 미충족 → 마커 강제 발화. 사후 window 780-799 SE=8/20=40% + 명단=7 동일 A PASS → cycle 800 마커 박제 X. TODOS BRANCHED 갱신 (local 30/origin 19).

## [0.7.93] — 2026-05-19

### Added
- cycle 798 explore-idea — Post-Ship 메타 문서화 Drift 패턴 신설 (wiki #201). 배포 후 공식 문서가 구현 코드 반영 못 하고 뒤처지는 "문서 유령 효과" 패턴. TODOS BRANCHED 갱신 (local 28/origin 17).

## [0.7.92] — 2026-05-19

### Changed
- cycle 797 curate — wiki lint CLEAN (200 entries, 0건 orphan/isolated/stale). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 793→797, SE oscillation 94→95회, wiki 199→200 entries, BRANCHED 16/11→26/16, N=20→16 batch). TODOS BRANCHED 갱신 (cycle 796→797, local 24→26 / origin 15→16). search-hits.json commit (totalQueries 159).

## [0.7.91] — 2026-05-19

### Added
- cycle 796 explore-idea — LLM Prompt Caching 비용 최적화 패턴 신설 (wiki #200 milestone). Claude/OpenAI/Gemini 캐싱 비교 + stable prefix 원칙 + ROI 계산 + 멀티에이전트 캐싱 패턴. lint CLEAN. TODOS BRANCHED 갱신 (local 24/origin 15).

## [0.7.90] — 2026-05-19

### Fixed
- cycle 795 fix-incident — PR #908 CI unblock: dashboard SOURCE_MAP undefined TypeError fix (agent-seed/worker-lesson source fallback). lint CLEAN. TODOS BRANCHED 갱신 (local 21/origin 14).

## [0.7.89] — 2026-05-19

### Fixed
- cycle 794 fix-incident — on-device-llm-quantization <400ms 렌더 fix (PR #958 CI unblock). lint CLEAN. TODOS BRANCHED 갱신 (local 18/origin 11).

## [0.7.88] — 2026-05-19

### Changed
- cycle 793 curate — wiki lint CLEAN (199 entries, 0건 orphan/isolated/stale). manifest CLEAN (1415 edges). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 791→793, SE #242→#243/oscillation 93→94회, BRANCHED 13/8→16/11, N=22→20 batch). TODOS BRANCHED 갱신 (cycle 792→793, local 15→16 / origin 10→11). moneyball worker-lesson auto-ingest 활발 (cycle 668, 5회/20분 burst). origin diff 확인: raw-sources/_archive 11건만 추가 (위키 entry 변경 없음).

## [0.7.87] — 2026-05-19

### Changed
- cycle 791 curate — android-ai 6 entries (aicore·gemini-nano·firebase-ai-logic·on-device-llm-quantization·ml-kit·mediapipe) 에 `android-ai-edge-vs-cloud-decision-framework` 역방향 connections 추가. wiki lint CLEAN (199 entries). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family — cycle 789→791, wiki 198→199, BRANCHED 9/5→13/8, N=24→22 batch). TODOS BRANCHED 갱신 (cycle 790→791, local 11→13 / origin 6→8).

## [0.7.86] — 2026-05-19

### Added
- cycle 790 explore-idea — android-ai 신규 entry: Android AI Edge vs Cloud 결정 프레임워크 (199 entries). 온디바이스·클라우드·하이브리드 4축 결정 기준 + 결정 순서도 + 하이브리드 fallback 패턴. wiki lint CLEAN. TODOS BRANCHED 갱신 (cycle 789→790, local 9→11 / origin 5→6).

## [0.7.85] — 2026-05-19

### Changed
- cycle 789 curate — wiki lint CLEAN (198 entries, 0건 orphan/stale). memory 3건 갱신 (project_bidirectional + project_develop_cycle_skill_family + MEMORY.md 인덱스 — cycle 785→789, SE oscillation 90→93회, N=28→24 batch, BRANCHED 4/2→9/5). TODOS BRANCHED 갱신 (cycle 788→789, local 8→9 ahead). SE Trigger-5: 마커 없음 (cycle 788 retro 마커 박제 X — A+B 충족 skip 확인). moneyball worker-lesson auto-ingest 활발 (cycle 660-662, GH runs all success).

## [0.7.84] — 2026-05-19

### Fixed
- cycle 785 curate — android-ai 10개 entry connections 중복 경로 수정 (category/category/slug → category/slug, 79개 패턴 + 5개 미해결 orphan 제거). wiki lint CLEAN (198 entries, 0건 orphan). TODOS BRANCHED 갱신 (local 4 / origin 2, CI 차단 명시). 로컬 validate-content + lint 모두 PASS.

## [0.7.83] — 2026-05-19

### Changed
- cycle 780 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). gstack learnings 0건. scan-promotions: 승격 후보 없음 (관찰 중 3건: react/develop-cycle-hub/mdx). TODOS BRANCHED 갱신 (local 40 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 779→780, BRANCHED 39→40, SE oscillation 87회 steady). SE Trigger-5: JSON tail-20 window 761-780 SE=7/20=35% B FAIL. 명단=8 (vs SE #236 명단=7) → A FAIL (명단 변화: fix-incident window 이탈, 비활성화 신호) → skip 조건 미충족 → cycle 781 SE #237 마커 박제.

## [0.7.82] — 2026-05-19

### Changed
- cycle 778 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — totalInvocations=98 unchanged, keep). scan-promotions: 승격 후보 없음 (관찰 중 3건: react/develop-cycle-hub/mdx). TODOS BRANCHED 갱신 (local 37 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 776→778, BRANCHED 35→37, SE oscillation 85→86회). SE Trigger-5: JSON tail-20 window 759-778 — 계산 예정.

## [0.7.81] — 2026-05-19

### Changed
- cycle 776 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — JIT search hit +1 = totalInvocations 98, connections 확인, keep). scan-promotions: 승격 후보 없음 (관찰 중 3건). TODOS BRANCHED 갱신 (local 35 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 775→776, BRANCHED 33→35, N=8→N=7 batch). SE Trigger-5: JSON tail-20 window 755-774 SE=8/20=40% B PASS. 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 777 마커 박제 X. oscillation 85회 steady-state.

## [0.7.80] — 2026-05-19

### Changed
- cycle 775 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — JIT search no match, confidence 3, connections 8개, false alarm 확인 → keep). scan-promotions: 승격 후보 없음 (관찰 중 3건). TODOS BRANCHED 갱신 (local 33 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 774→775, BRANCHED 30→33). SE Trigger-5: JSON tail-20 window 754-773 SE=8/20=40% B PASS. 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 776 마커 박제 X. oscillation 85회 steady-state.

## [0.7.79] — 2026-05-19

### Changed
- cycle 773 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — keep 결정 유지). scan-promotions: 승격 후보 없음 (관찰 중 3건). INDEX.md 수정 반영 (sentry-serverless-flush +4 connections). TODOS BRANCHED 갱신 (local 29→30 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 772→773, BRANCHED 29→30). search-hits totalInvocations=96 (+1, JIT hit: retros/2026-05-12-cycles-331-332 curate pattern). SE Trigger-5: JSON tail-20 window 753-772 SE=8/20=40% B PASS. 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 774 마커 박제 X. oscillation 85회 steady-state.

## [0.7.78] — 2026-05-19

### Changed
- cycle 772 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — confidence 3, connections 8개, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). TODOS BRANCHED 갱신 (local 28→29 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 769→772, SE oscillation 83→85회, BRANCHED 24→29, SE #235 완료). SE Trigger-5: JSON tail-20 window 752-771 SE=8/20=40% B PASS. 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 773 마커 박제 X. oscillation 85회 steady-state.

## [0.7.77] — 2026-05-19

### Changed
- cycle 769 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — confidence 3, connections 8개, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). search-hits totalQueries=139 (unchanged). TODOS BRANCHED 갱신 (local 22→24 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 768→769, BRANCHED 22→24). SE Trigger-5: JSON tail-20 window 750-769 SE=7/20=35% B FAIL (cycle 768 retro 오계산 보정 — 실제 7회, 8회 아님). 명단=7 동일(A PASS). skip 조건 미충족 → cycle 770 마커 박제. SE #235 강제 발화 예정. oscillation 83회 steady-state.

## [0.7.76] — 2026-05-19

### Changed
- cycle 768 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — ambient workers:all 설계 의도, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). search-hits totalQueries=139 (+1). TODOS BRANCHED 갱신 (local 21→22 / origin 1). memory 2건 갱신 (project_bidirectional + project_develop_cycle_skill_family 763→768, SE oscillation 83회, BRANCHED 22). SE: 마커 없음 (skip 조건 A+B 충족 — window 748-767 SE=8/20=40% B PASS. 명단=7 동일 A PASS). oscillation 83회 steady-state.

## [0.7.75] — 2026-05-19

### Changed
- cycle 763 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — confidence 3, connections 8개, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). search-hits totalQueries=138 (unchanged). TODOS BRANCHED 갱신 (local 14→16 / origin 1). memory 2건 갱신 (project_bidirectional 762→763 / project_develop_cycle_skill_family 762→763). SE Trigger-5: JSON tail-20 window 744-763 SE=7/20=35% B FAIL (cycle 743 SE 이탈 + cycle 763 curate 진입). 명단=7 동일(A PASS). skip 조건 미충족 → cycle 764 마커 박제. SE #231 강제 발화 예정. oscillation 79회 steady-state.

## [0.7.74] — 2026-05-19

### Changed
- cycle 762 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 1건 보관 (sentry-serverless-flush — confidence 3, connections 8개, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). search-hits totalQueries=138. TODOS BRANCHED 갱신 (local 13→14 / origin 1). memory 2건 갱신 (project_bidirectional 759→762 / project_develop_cycle_skill_family 759→762). SE: 마커 없음 (skip 조건 A+B 충족, cycle 761 사후 window 742-761 SE=8/20=40% B PASS. 명단=7 동일 A PASS). oscillation 79회 steady-state.

## [0.7.73] — 2026-05-19

### Changed
- cycle 759 curate — wiki lint CLEAN (184 entries local, 188 on origin/main; BRANCHED 상태). JIT Unused 2건 보관 (sentry-pii-scrubbing-beforesend + sentry-serverless-flush — confidence 3, connections 충분, archive 불필요). scan-promotions: 승격 후보 없음 (관찰 중 3건). search-hits totalQueries=137. TODOS 갱신: PR #882 [PENDING] → DONE (c3f50bf 포함) + 신규 BRANCHED R6 항목. memory 2건 갱신 (project_bidirectional 758→759 / project_develop_cycle_skill_family 758→759). SE Trigger-5: JSON tail-20 window 740-759 SE=7/20=35% B FAIL (cycle 758 retro JSON 실측 = 7, 39-758 retro 8/20 언더카운트 보정). 명단=7 동일(A PASS). skip 조건 미충족 → cycle 760 마커 박제. SE #229 강제 발화 예정. oscillation 78회.

## [0.7.72] — 2026-05-19

### Fixed
- cycle 758 fix-incident — PR #882 Daily Ingest CI 차단 해소. multimodal-ai-model-serving-architecture-patterns.mdx Mermaid cylinder shape [("label")] → ["label"] 변환 (3건). AUTO-FIX #1 regex camelCase ID 미매치 버그 우회. INDEX.md rebase 충돌 해소 (타임스탬프 라인 1건). 4 신규 entries 머지 완료 (총 188 entries on origin/main). SE Trigger-5 평가: tail-20 window 739-758 SE=8/20=40% B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 759 마커 박제 X. oscillation 77회 steady-state.

## [0.7.71] — 2026-05-19

### Changed
- cycle 757 skill-evolution SE #228 fast-path — window 737-756 SE=7/20=35% B FAIL + 명단=7 동일(A PASS) → fast-path 적용. oscillation 74회(77회 예정치에서 실 계산 74회). MIGRATION-PATH #228 append. 사후 window 738-757: SE=8/20=40% B PASS. 명단=7 동일(A PASS) → skip 조건 A+B 충족 → cycle 758 마커 박제 X.

## [0.7.70] — 2026-05-19

### Changed
- curate cycle 756 — wiki lint CLEAN (184 entries, 0 orphan/isolated/stale; JIT Unused 2건 보관: sentry-pii-scrubbing-beforesend + sentry-serverless-flush — confidence 3 complete, connections 충분, archive 불필요). scan-promotions: 승격 후보 없음. search-hits totalQueries=133 (unchanged). PR #882 Daily Ingest 2026-05-19 (4 신규 entries): BRANCHED 방지 위해 머지 보류 — Mermaid fix (fix/pr882-mermaid-cylinder-752) push 선행 필요 (R6 대기). memory 2건 갱신 (project_bidirectional 755→756 / project_develop_cycle_skill_family 755→756). SE Trigger-5 평가: tail-20 window 736-755 SE=8/20=40%≥40% B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 757 마커 박제 X. oscillation 76회 steady-state.

## [0.7.69] — 2026-05-19

### Changed
- curate cycle 755 — wiki lint CLEAN (184 entries, 0 orphan/isolated/stale; JIT Unused 2건 보관: sentry-pii-scrubbing-beforesend + sentry-serverless-flush — confidence 3 complete, connections 충분, archive 불필요). scan-promotions: 승격 후보 없음. search-hits totalQueries=133 (unchanged). memory 2건 갱신 (project_bidirectional 754+ cycle 수치 갱신 / project_develop_cycle_skill_family 754→755 state 갱신). SE Trigger-5 평가: tail-20 window 735-754 SE=8/20=40%≥40% B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 756 마커 박제 X. oscillation 76회 steady-state.

## [0.7.68] — 2026-05-19

### Fixed
- cycle 754 review-code — JSX escape fix 2건: `N<25`→`N&lt;25` (journal-018), `<0.55`→`&lt;0.55` (journal-025). MDX JSX parse 위험 제거.

### Changed
- sentry-serverless-flush connections 4→8 (parity with sibling sentry-pii-scrubbing-beforesend): drift-detection-methodology, guard-test-pattern, ambient-knowledge-injection, hub-worker-compounding-pattern 추가. health 9.8/10 → review 10/10 CLEAN. SE Trigger-5: tail-20 734-753 SE=8/20=40% B PASS. 명단=7 동일 A PASS. oscillation 76회 steady-state.

## [0.7.67] — 2026-05-19

### Changed
- curate cycle 753 — wiki lint CLEAN (184 entries, 0 orphan/isolated/stale; JIT unused 2건 보관: sentry-pii-scrubbing-beforesend + sentry-serverless-flush — break-glass 참조형). scan-promotions: 승격 후보 없음 (react=2, develop-cycle-hub=1, mdx=1). search-hits totalQueries=132 (+1). TODOS BRANCHED [P0] DONE (cycle 753 git pull fast-forward 0/0 해소). PR #882 Mermaid fix branch [PENDING] 분리 (push R6). SE Trigger-5 평가: tail-20 733-752 SE=8/20=40%≥40% B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 754 마커 박제 X. oscillation 75회 steady-state.

## [0.7.66] — 2026-05-19

### Fixed
- PR #882 Mermaid cylinder shape CI failure: `ImageModel[("Image Model")]` → `ImageModel["Image Model"]` (3줄 변경). origin/main 에 CYLINDER_SHAPE_RE fix (6c90597) 미반영으로 구 validator 가 cylinder shape 오탐. fix 커밋 `56faadf` — branch `fix/pr882-mermaid-cylinder-752`, push 후 CI 재실행 필요.

### Changed
- curate cycle 752 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=131 (unchanged). TODOS BRANCHED N=202+ (local 45/origin 57). PR #882 daily ingest 4 new entries — CI UNSTABLE (Mermaid fix commit 완료, push 대기). SE Trigger-5 평가: skip 조건 A+B 충족 유지 → cycle 752 마커 박제 X. oscillation 74회 steady-state. (N=380 batch ~359/380)

## [0.7.65] — 2026-05-19

### Changed
- curate cycle 751 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=131 (+1). memory 2건 갱신 (project_develop_cycle_skill_family cycle 749→751 + SE oscillation 73→74회 + BRANCHED 39/57→42/57 / project_bidirectional_compound_growth_goal description 749+→750+ + ~349→~358/380). SE Trigger-5 평가: tail-20 window 731-750 SE=8/20=40%≥40% → B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 752 마커 박제 X. oscillation 74회 steady-state. (N=380 batch ~358/380)

## [0.7.64] — 2026-05-19

### Changed
- curate cycle 749 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=130 (+4). memory 2건 갱신 (project_develop_cycle_skill_family cycle 747→749 + SE oscillation 72→73회 + BRANCHED 36/57→39/57 / project_bidirectional_compound_growth_goal description cycle 746→748 + ~348→~349/380). TODOS BRANCHED N=202+ (local 39/origin 57). SE Trigger-5 평가: tail-20 window 730-749 SE=8/20=40%≥40% → B PASS. 명단=7 동일(A PASS). skip 조건 A+B 충족 → cycle 750 마커 박제 X. oscillation 73회 stable steady-state. (N=380 batch ~349/380)

## [0.7.63] — 2026-05-19

### Changed
- curate cycle 747 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. memory 2건 갱신 (project_develop_cycle_skill_family cycle 741→747 + SE oscillation 68→72회 + BRANCHED 29/57→36/57 / project_bidirectional_compound_growth_goal description cycle 740→746 + ~341→~348/380). TODOS BRANCHED N=202+ (local 36/origin 57). SE Trigger-5 평가: skip 조건 A+B 충족 → cycle 747 마커 박제 X. oscillation 72회 stable steady-state. (N=380 batch ~348/380)

## [0.7.62] — 2026-05-19

### Changed
- curate cycle 741 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. memory 2건 갱신 (project_develop_cycle_skill_family cycle 733→741 + SE oscillation 65→68회 + BRANCHED 17/6→29/57 / project_bidirectional_compound_growth_goal description cycle 739→740 + BRANCHED 갱신). SE Trigger-5 평가: cycle 740 skip 조건 A+B 충족 → cycle 741 마커 박제 X (oscillation 68회 stable steady-state). TODOS BRANCHED N=202+ (local 29/origin 57). (N=380 batch ~341/380)

## [0.7.61] — 2026-05-19

### Changed
- curate cycle 739 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. CHANGELOG 0.7.61 bump. TODOS BRANCHED N=202+ 갱신 (local 26/origin 55). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: tail-20 window 720-739 SE=7/20=35% < 40% → B FAIL. 명단=7 동일(A PASS). Skip 조건 A+B 미충족 → cycle 740 SE #222 마커 SET. oscillation 68회 dogfood 예정. (N=380 batch ~340/380)

## [0.7.60] — 2026-05-18

### Changed
- curate cycle 733 — wiki lint CLEAN (182 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=126 (변화 없음). CHANGELOG 0.7.60 bump. TODOS BRANCHED N=202+ 갱신 (local 17/origin 6). memory 3건 갱신 (project_bidirectional/project_develop_cycle_skill_family frontmatter+body / MEMORY.md index — cycle 731→733, BRANCHED 13/6→17/6, wiki 164→182 정정, N=337→338/380). SE Trigger-5 평가: JSON tail-20 window 713-732 SE=8/19=42%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 734 마커 박제 X. oscillation 65회 dogfood 유지. (N=380 batch ~339/380)

## [0.7.59] — 2026-05-18

### Changed
- curate cycle 731 — wiki lint CLEAN (182 entries, +18 auto-ingest PRs 자동 머지, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=126 (+1). CHANGELOG 0.7.59 bump. TODOS BRANCHED N=202 유지 (local 13/origin 6). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사전 window 711-730 (724 MISSING artifact): SE=9/19=47%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 732 마커 박제 X. oscillation 65회 dogfood 유지. (N=380 batch ~337/380)

## [0.7.58] — 2026-05-18

### Changed
- curate cycle 729 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=125 (+9). CHANGELOG 0.7.58 bump. TODOS BRANCHED N=201→202 갱신 (local 9/origin 6). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 710-729: SE=9/19=47%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 730 마커 박제 X. oscillation 65회 dogfood 유지. (N=380 batch ~335/380)

## [0.7.57] — 2026-05-18

### Changed
- curate cycle 720 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=116 (+1). CHANGELOG 0.7.57 bump. TODOS BRANCHED N=201 갱신 (local 294/origin 126). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 701-720: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 721 SE #215 강제 발화 예정. oscillation 61회 dogfood. (N=380 batch ~326/380)

## [0.7.56] — 2026-05-18

### Changed
- curate cycle 718 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=115 (+0). CHANGELOG 0.7.56 bump. TODOS BRANCHED N=199→200 갱신 (local 291/origin 125). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 699-718: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 719 SE #214 강제 발화 예정. oscillation 60회 dogfood. (N=380 batch ~325/380)

## [0.7.55] — 2026-05-18

### Changed
- curate cycle 715 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=115 (+0). CHANGELOG 0.7.55 bump. TODOS BRANCHED N=196→197 갱신 (local 287/origin 122). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 696-715: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 716 SE #212 강제 발화 예정. oscillation 57회 dogfood. (N=380 batch ~321/380)

## [0.7.54] — 2026-05-18

### Changed
- curate cycle 713 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=115 (+2). CHANGELOG 0.7.54 bump. TODOS BRANCHED N=194→195 갱신 (local 283/origin 118). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 694-713: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 714 SE #211 마커 박제 X. oscillation 57회 dogfood. (N=380 batch ~319/380)

## [0.7.53] — 2026-05-18

### Changed
- curate cycle 711 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=113 (+2). CHANGELOG 0.7.53 bump. TODOS BRANCHED N=193 갱신 (local 280/origin 118). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 692-711: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 712 SE #210 강제 발화 예정. oscillation 56회 dogfood. (N=380 batch ~317/380)

## [0.7.52] — 2026-05-18

### Changed
- curate cycle 709 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음. search-hits totalQueries=111 (+0). CHANGELOG 0.7.52 bump. TODOS BRANCHED N=191→192 갱신 (local 277/origin 115). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 689-708: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 709 마커 박제 X. oscillation 56회 dogfood. (N=380 batch ~316/380)

## [0.7.51] — 2026-05-18

### Changed
- curate cycle 707 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). 의미 중복 감지: fine-tuning 4 entry 클러스터 (llm-fine-tuning-*) 모두 draft/confidence 1, 외부 연결 20+건 복잡도로 이번 cycle 병합 skip — 전용 dedupe 사이클 후보 기록. scan-promotions: 승격 후보 없음. search-hits totalQueries=110 (+0). CHANGELOG 0.7.51 bump. TODOS BRANCHED N=189→190 갱신 (local 273/origin 113). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 687-706: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 708 마커 박제 X. oscillation 55회 dogfood. (N=380 batch ~311/380)

## [0.7.50] — 2026-05-18

### Changed
- review-code cycle 706 — health 10/10 (tsc+eslint CLEAN, vitest 93/93). simplify 5 fixes: generate-lesson loadAllEntryFiles() wrapper 제거 (loadMdxEntries 직접 호출); generate-content-manifest while(true)+break → 명시적 조건 loop; scan-promotions isAlreadyPromoted existsSync+readFileSync → try/catch (TOCTOU 제거), extractPatterns readFileSync loop try/catch 추가, suggestPromotionType if/else chain → PROMOTION_MAP lookup table, promotedCache overThreshold 이후 빌드 (N disk read 절감). commit 23e55f8. CHANGELOG 0.7.50 bump. TODOS BRANCHED N=188→189 갱신 (local 271/origin 110). memory 2건 갱신. SE Trigger-5 평가: JSON tail-20 사후 window 687-706: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 707 마커 박제 X. oscillation 55회 dogfood. (N=380 batch ~310/380)

## [0.7.49] — 2026-05-18

### Changed
- curate cycle 705 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalInvocations +1 (skipped+1). CHANGELOG 0.7.49 bump. TODOS BRANCHED N=187→188 갱신 (local 268/origin 110). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사전 window 685-704: SE=8/20=40%≥40% → B_PASS + 명단=7 동일(A_PASS) → 조건 A+B 충족 → cycle 706 마커 박제 X. oscillation 55회 dogfood. (N=380 batch ~311/380)

## [0.7.48] — 2026-05-18

### Changed
- curate cycle 704 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=109 (+1). CHANGELOG 0.7.48 bump. TODOS BRANCHED N=186→187 갱신 (local 266/origin 109). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). (N=380 batch ~310/380)

## [0.7.47] — 2026-05-18

### Changed
- curate cycle 703 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=108 (+1). CHANGELOG 0.7.47 bump. TODOS BRANCHED N=185 갱신 (local 264/origin 109). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 684-703: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 704 마커 박제 X. oscillation 55회 dogfood. (N=380 batch ~309/380)

## [0.7.46] — 2026-05-18

### Changed
- curate cycle 701 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=107 (변화 없음). CHANGELOG 0.7.46 bump. TODOS BRANCHED N=183→184 갱신 (local 261/origin 108). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 사후 window 682-701: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → SE 마커 박제 → cycle 702 SE #208 강제 발화 예정. oscillation 54회 dogfood. (N=380 batch ~307/380)

## [0.7.45] — 2026-05-18

### Changed
- curate cycle 697 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=107 (+2). CHANGELOG 0.7.45 bump. TODOS BRANCHED N=179→180 갱신 (local 256→257/origin 107). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 677-696: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 697 마커 X. 사후 window 678-697: SE=7/20=35%<40% → B_FAIL → 마커 SET → cycle 698 SE #205 강제 발화 예정. oscillation 51회 dogfood. (N=380 batch ~303/380)

## [0.7.44] — 2026-05-18

### Changed
- curate cycle 693 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=105 (변화 없음). CHANGELOG 0.7.44 bump. TODOS BRANCHED N=175→176 갱신 (local 251/origin 105). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 673-692: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 694 SE 강제 발화 X. (N=380 batch ~300/380)

## [0.7.43] — 2026-05-18

### Changed
- curate cycle 692 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=105 (+2). CHANGELOG 0.7.43 bump. TODOS BRANCHED N=174→175 갱신 (local 249/origin 103). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 672-691: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 693 SE 강제 발화 X. (N=380 batch ~299/380)

## [0.7.42] — 2026-05-18

### Changed
- curate cycle 691 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=103 (변화 없음). CHANGELOG 0.7.42 bump. TODOS BRANCHED N=173→174 갱신 (local 247/origin 103). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 671-690: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 692 SE 강제 발화 X. (N=380 batch ~298/380)

## [0.7.41] — 2026-05-18

### Changed
- curate cycle 689 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). search-hits totalQueries=103 (+1). CHANGELOG 0.7.41 bump. TODOS BRANCHED N=171→172 갱신 (local 244/origin 100). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 669-688: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → SE 마커 박제 → cycle 690 SE #202 강제 발화 예정. (N=380 batch ~296/380)

## [0.7.40] — 2026-05-18

### Changed
- curate cycle 688 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.40 bump. TODOS BRANCHED N=170→171 갱신 (local 242/origin 99). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=102 (변화 없음). SE Trigger-5 평가: JSON tail-20 window 668-687: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 689 SE 강제 발화 X. (N=380 batch ~295/380)

## [0.7.39] — 2026-05-18

### Changed
- curate cycle 686 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.39 bump. TODOS BRANCHED N=168→169 갱신 (local 239/origin 98). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=102 (변화 없음). SE Trigger-5 평가: JSON tail-20 window 667-686: SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 687 SE #201 마커 박제 (cycle 685 retro SE=8/20 오산 교정: 실제 window 666-685 SE=7). (N=380 batch ~290/380)

## [0.7.38] — 2026-05-18

### Changed
- curate cycle 685 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.38 bump. TODOS BRANCHED N=167→168 갱신 (local 237/origin 97). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=102 (+1). SE Trigger-5 평가: JSON tail-20 window 666-685: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 686 SE 강제 발화 X. (N=380 batch ~289/380)

## [0.7.37] — 2026-05-18

### Changed
- review-code cycle 684 retro-only — health 10/10 PERFECT (tsc clean, eslint clean, 93/93 tests pass, wiki lint CLEAN 164 entries). No simplification targets after cycle 672 refactor. TODOS BRANCHED N=166→167 갱신 (local 236/origin 96). SE Trigger-5 평가: JSON tail-20 window 665-684: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 685 SE 강제 발화 X. (N=380 batch ~288/380)

## [0.7.36] — 2026-05-18

### Changed
- curate cycle 683 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.36 bump. TODOS BRANCHED N=165→166 갱신 (local 234/origin 95). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=101 (변화 없음). SE Trigger-5 평가: JSON tail-20 window 663-682: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 684 SE 강제 발화 X. (N=380 batch ~287/380)

## [0.7.35] — 2026-05-18

### Changed
- curate cycle 682 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.35 bump. TODOS BRANCHED N=164→165 갱신 (local 232/origin 93). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=101 (변화 없음). SE Trigger-5 평가: JSON tail-20 window 662-681: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 683 SE 강제 발화 X. (N=380 batch ~286/380)

## [0.7.34] — 2026-05-18

### Changed
- curate cycle 680 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.34 bump. TODOS BRANCHED N=162→163 갱신 (local 229/origin 92). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=101 (변화 없음). SE #200 마커 유지 (R3 안전장치 발동 — 직전 3 cycle 677/678/679 모두 skill-evolution → 회피, 마커 cycle 681 carry-over). (N=380 batch ~285/380)

## [0.7.33] — 2026-05-18

### Changed
- curate cycle 676 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.33 bump. TODOS BRANCHED N=158→159 갱신 (local 224/origin 88). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=101. SE Trigger-5 평가: JSON tail-20 window 656-675: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 677 SE #197 마커 박제 X. (N=380 batch ~282/380)

## [0.7.32] — 2026-05-18

### Changed
- curate cycle 675 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.32 bump. TODOS BRANCHED N=157→158 갱신 (local 222/origin 87). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). search-hits totalQueries=99. SE Trigger-5 평가: JSON tail-20 window 655-674: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 675 SE #197 마커 박제 X. (N=380 batch ~281/380)
- review-code cycle 672 — health 10/10 stable (28+회 연속). simplify 2 fixes: generate-content-manifest byCategory 단일 패스 통합 + lint-content checkPatterns 4-pass→1-pass.
- skill-evolution cycles 673-674 — SE #195/#196 fast-path SUCCESS (oscillation 42회). fast-path: 명단=8 동일(A_PASS) + window SE rate oscillation → MIGRATION-PATH append + 마커 삭제.

## [0.7.31] — 2026-05-18

### Changed
- curate cycle 671 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.31 bump. TODOS BRANCHED N=154→155 갱신 (local 216/origin 83). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 650-669: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 671 SE #195 마커 박제 X. (N=380 batch ~277/380)

## [0.7.30] — 2026-05-18

### Changed
- curate cycle 669 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.30 bump. TODOS BRANCHED N=153→154 갱신 (local 213/origin 81). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). data/search-hits.json 커밋 (totalQueries=97). SE Trigger-5 평가: JSON tail-20 window 649-668: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 670 SE #195 마커 박제 X. (N=380 batch ~275/380)

## [0.7.29] — 2026-05-18

### Changed
- curate cycle 666 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.29 bump. TODOS BRANCHED N=150→151 갱신 (local 209/origin 78). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). data/search-hits.json 커밋 (totalQueries=96). SE Trigger-5 평가: JSON tail-20 window 646-665: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 667 SE #194 마커 박제 X. (N=380 batch ~272/380)

## [0.7.28] — 2026-05-18

### Changed
- curate cycle 664 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.28 bump. TODOS BRANCHED N=147 갱신 (local 207/origin 76). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 644-663: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 665 SE #193 마커 박제 X. (N=380 batch ~269/380)

## [0.7.27] — 2026-05-18

### Changed
- curate cycle 662 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.27 bump. TODOS BRANCHED N=146→147 갱신 (local 203/origin 75). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 643-662: 642(curate) 이탈+662(curate) 진입 → SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → 조건 A+B 충족 → cycle 663 SE #193 마커 박제 X. (N=380 batch ~267/380)

## [0.7.26] — 2026-05-18

### Changed
- curate cycle 660 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.26 bump. TODOS BRANCHED N=145→146 갱신 (local 200/origin 74). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가 pending (retro 단계). (N=380 batch ~266/380)
- skill-evolution cycles 656-659 — SE #189~#192 fast-path SUCCESS (4회 연속, oscillation 36→39회). 명단=8 동일(A_PASS) + window SE oscillation 30~40% 구간. cycle 659 window 640-659 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 660 마커 박제 X.

## [0.7.25] — 2026-05-18

### Changed
- curate cycle 655 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.25 bump. TODOS BRANCHED N=140→141 갱신 (local 194/origin 71). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 636-655 SE=6/20=30%<40% → B_FAIL + 명단=8 동일(A_PASS) → 조건 A+B 미충족 → cycle 656 SE #189 마커 박제. (N=380 batch ~261/380)

## [0.7.24] — 2026-05-18

### Changed
- curate cycle 653 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.24 bump. TODOS BRANCHED N=138→139 갱신 (local 191/origin 69). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 634-653 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 654 SE #188 마커 박제 X. (N=380 batch ~254/380)

## [0.7.23] — 2026-05-18

### Changed
- curate cycle 650 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.23 bump. TODOS BRANCHED N=135→136 갱신 (local 187/origin 68). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 631-650 SE=6/20=30%<40% → B_FAIL + 명단=8 동일(A_PASS) → cycle 651 SE #186 마커 박제. (N=380 batch ~253/380)

## [0.7.22] — 2026-05-18

### Changed
- curate cycle 648 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.22 bump. TODOS BRANCHED N=133→134 갱신 (local 184/origin 68). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 629-648 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 649 마커 박제 X. (N=380 batch ~252/380)

## [0.7.21] — 2026-05-18

### Changed
- curate cycle 646 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.21 bump. TODOS BRANCHED N=131→132 갱신 (local 181/origin 68). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 626-645 SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → cycle 647 SE #185 마커 박제. (N=380 batch ~251/380)

## [0.7.20] — 2026-05-18

### Changed
- skill-evolution cycle 643 — SE #184 fast-path SUCCESS (oscillation 32회). 명단=8 동일(A_PASS) + window 624-643 SE=8/20=40%≥40%(B_PASS) → cycle 644 SE #185 마커 박제 X. TODOS BRANCHED N=128→129 갱신 (local 177/origin 68). MIGRATION-PATH #184 append. (N=380 batch ~249/380)
- curate cycle 644 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.20 bump. TODOS BRANCHED N=129→130 갱신 (local 178→179/origin 68). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 625-644 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 645 마커 X. (N=380 batch ~250/380)

## [0.7.19] — 2026-05-18

### Changed
- review-code cycle 641 — health 10/10 stable (19회 연속). retro-only (BRANCHED state). SE Trigger-5 평가: JSON tail-20 window 622-641 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 642 마커 X. TODOS BRANCHED N=126→127 갱신 (local 174/origin 67). (N=380 batch ~247/380)
- curate cycle 642 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.19 bump. TODOS BRANCHED N=127→128 갱신 (local 175/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 623-642 SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → cycle 643 SE #184 마커 박제. (N=380 batch ~248/380)

## [0.7.18] — 2026-05-18

### Changed
- review-code cycle 639 — health 10/10 stable (18회 연속). SE Trigger-5 평가: JSON tail-20 window 620-639 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 640 마커 X. TODOS BRANCHED N=124→125 갱신 (local 171/origin 67). (N=380 batch ~245/380)
- curate cycle 640 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.18 bump. TODOS BRANCHED N=125→126 갱신 (local 172/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 621-640 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 641 마커 X. (N=380 batch ~246/380)

## [0.7.17] — 2026-05-18

### Changed
- skill-evolution cycles 634-637 — SE #177~#180 fast-path SUCCESS (4회 연속, oscillation 28→31회). 명단=8 동일(A_PASS) + window SE=35~40% oscillation 구간 진행. TODOS BRANCHED N=119→123 갱신 (local 163→169/origin 67). cycle 637 window 618-637 SE=8/20=40%≥40% → B_PASS + 명단=8 동일 → cycle 638 마커 X.
- curate cycle 638 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.17 bump. TODOS BRANCHED N=123→124 갱신 (local 169/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 618-637 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 639 마커 X. (N=380 batch ~245/380)

## [0.7.16] — 2026-05-18

### Changed
- curate cycle 633 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.16 bump. TODOS BRANCHED N=118→119 갱신 (local 162/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: JSON tail-20 window 613-632 SE=7/20=35%<40% → B_FAIL + 명단=8 동일(A_PASS) → cycle 634 SE #177 강제 발화 예정. (N=380 batch ~240/380)

## [0.7.15] — 2026-05-18

### Changed
- curate cycle 631 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.15 bump. TODOS BRANCHED N=116→117 갱신 (local 159/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가 예정 (cycle 631 retro). (N=380 batch ~237/380)

## [0.7.14] — 2026-05-18

### Changed
- review-code cycle 627 — health 10/10 stable (15회 연속). generate-content-manifest dateSet 이중 생성 제거 + totalComplete redundant filter 제거 (refactor). SE Trigger-5 평가: window 608-627 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 628 마커 X. TODOS BRANCHED N=113→114 갱신 (local 154/origin 67). (N=380 batch ~233/380)
- curate cycle 628 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.14 bump. TODOS BRANCHED N=114 갱신 (local 155/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: window 608-627 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 629 마커 X. (N=380 batch ~234/380)

## [0.7.13] — 2026-05-18

### Changed
- review-code cycle 624 — health 10/10 stable (14회 연속). generate-content-manifest loadMdxEntries 재사용 + matter 데드 임포트 제거 (refactor). SE Trigger-5 마커 SET (window 605-624: SE=7/20=35%<40% → B_FAIL → cycle 625 SE #174 강제 발화). TODOS BRANCHED N=110→111 갱신 (local 149/origin 67). (N=380 batch ~231/380)
- skill-evolution cycle 625 — SE #174 fast-path SUCCESS (oscillation 25회). 명단=8 동일(A_PASS) + window 606-625 SE=8/20=40%≥40%(B_PASS) → cycle 626 마커 X. TODOS BRANCHED N=111→112 갱신 (local 150/origin 67). (N=380 batch ~232/380)
- curate cycle 626 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). memory 2건 갱신 (bidirectional: cycle 615-625 진행 로그 추가 / develop_cycle_skill_family: cycle 625 + SE #174 반영). SE Trigger-5 평가: window 606-625 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 627 마커 X. TODOS BRANCHED N=112 갱신. (N=380 batch ~232/380)

## [0.7.12] — 2026-05-18

### Changed
- review-code cycle 621 — health 10/10 stable (13회 연속). /simplify CLEAN. TODOS BRANCHED N=108 갱신 (local 144/origin 67). SE Trigger-5 마커 SET (window 602-621: SE=7/20=35%<40% → B_FAIL → cycle 622 SE #173 강제 발화). (N=380 batch ~228/380)
- skill-evolution cycle 622 — SE #173 fast-path SUCCESS (oscillation 24회). 명단=8 동일(A_PASS) + window 603-622 SE=8/20=40%≥40%(B_PASS) → cycle 623 마커 X. TODOS BRANCHED N=109 갱신 (local 145/origin 67). (N=380 batch ~229/380)
- curate cycle 623 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.12 bump. TODOS BRANCHED N=109→110 갱신 (local 146/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: window 603-622 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 624 마커 X. (N=380 batch ~230/380)

## [0.7.11] — 2026-05-18

### Changed
- review-code cycle 619 — health 10/10 stable (12회 연속). /simplify CLEAN. TODOS BRANCHED N=106→107 갱신 (local 141→142/origin 67). SE Trigger-5 마커 X (window 600-619: SE=8/20=40%≥40% → B_PASS → cycle 620 skip). (N=380 batch ~226/380)
- curate cycle 620 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.11 bump. TODOS BRANCHED N=106→107 갱신 (local 142/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: window 601-620 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 621 마커 X. (N=380 batch ~227/380)

## [0.7.10] — 2026-05-17

### Changed
- skill-evolution cycles 615/616 — SE #171/#172 fast-path SUCCESS (oscillation 22/23회). TODOS BRANCHED N=103→105 갱신 (local 136→138/origin 65→67). SE Trigger-5 마커 X (window 597-616: SE=8/20=40%≥40% → B_PASS + 명단=8 동일 → A_PASS → cycle 617 skip). (N=380 batch ~221→222/380)
- review-code cycle 617 — health 10/10 stable. /simplify CLEAN. TODOS BRANCHED N=105 갱신 (local 138/origin 67). SE Trigger-5 마커 X (window 598-617: SE=8/20=40%≥40% → B_PASS → cycle 618 skip). (N=380 batch ~223/380)
- curate cycle 618 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.10 bump. TODOS BRANCHED N=105→106 갱신 (local 139→140/origin 67). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 평가: window 599-618 SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 619 마커 X. (N=380 batch ~225/380)

## [0.7.9] — 2026-05-17

### Changed
- curate cycle 614 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.9 bump. TODOS BRANCHED N=102 갱신 (local 134/origin 65). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 마커 X (window 594-613: SE=8/20=40%≥40% → B_PASS + 명단=8 동일 → A_PASS → cycle 615 skip 예정). (N=380 batch ~219/380)
- skill-evolution cycles 612/613 — SE #169/#170 fast-path SUCCESS (oscillation 20/21회). TODOS BRANCHED N=100→102 갱신 (local 131→134/origin 64→65).

## [0.7.8] — 2026-05-17

### Changed
- curate cycle 611 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.8 bump. TODOS BRANCHED N=99→100 갱신 (local 130/origin 63). SE Trigger-5 마커 X (window 592-611: SE=8/20=40%≥40% → B_PASS + 명단=8 동일 → A_PASS → cycle 612 skip 예정).
- review-code cycle 610 — generate-content-manifest MS_PER_DAY 상수 추출 + danglingConnections O(n²)→O(n) fix. TODOS BRANCHED N=98→99 갱신 (local 129/origin 62).

## [0.7.7] — 2026-05-17

### Changed
- curate cycle 609 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. stale SE marker (cycle 607) 삭제 확인 (cycle 608 fast-path 미삭제 버그 해소). CHANGELOG 0.7.7 bump. TODOS BRANCHED N=97→98 갱신 (local 126/origin 61). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE Trigger-5 마커 X (window 589-608: SE=8/20=40%≥40% → B_PASS + 명단=8 동일 → A_PASS → cycle 610 skip 예정). (N=380 batch ~216/380)

## [0.7.6] — 2026-05-17

### Changed
- skill-evolution cycle 603 — SE #166 fast-path SUCCESS (oscillation 17회). window 584-603: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 604 SE skip. TODOS BRANCHED N=92 갱신 (local 118/origin 57). (N=380 batch ~209/380)
- review-code cycle 604 — health 10/10 clean. /simplify + /review adversarial no changes needed (코드 이미 clean). TODOS BRANCHED N=92→93 갱신 (local 119/origin 57). SE Trigger-5 마커 X (window 585-604: SE=8/20=40%≥40% → B_PASS → cycle 605 skip). (N=380 batch ~210/380)
- curate cycle 605 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.6 bump. TODOS BRANCHED N=93→94 갱신 (local 120/origin 58). memory 2건 갱신. SE Trigger-5 마커 X (window 586-605: B_PASS 유지 예상 → cycle 606 skip 예정). (N=380 batch ~211/380)

## [0.7.5] — 2026-05-17

### Changed
- skill-evolution cycle 601 — SE #165 fast-path SUCCESS (oscillation 16회). window 582-601: SE=8/20=40%≥40% → B_PASS + 명단=8 동일(A_PASS) → cycle 602 SE skip. TODOS BRANCHED N=90 갱신 (local 115/origin 53). (N=380 batch ~207/380)
- curate cycle 602 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.5 bump. TODOS BRANCHED N=90→91 갱신 (local 115/origin 53). SE Trigger-5 마커 X (window 582-601: SE=8/20=40%≥40% → B_PASS → cycle 603 skip 예정). (N=380 batch ~208/380)

## [0.7.4] — 2026-05-17

### Changed
- review-code cycle 599 — nodePointerAreaPaint roadmap type 누락 수정 (hit-test area 불일치 버그). /health 10/10 확인. /simplify + /review adversarial clean. TODOS BRANCHED N=88→89 갱신 (local 111/origin 53). SE Trigger-5 마커 X (window 579-598: SE=8/20=40%≥40% → B_PASS → cycle 600 skip 예정). (N=380 batch ~205/380)
- curate cycle 600 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.4 bump. TODOS BRANCHED N=89 갱신 (local 113/origin 53). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE 마커 평가: window 580-599 SE=7/20=35%<40% → B_FAIL 재평가 예정. (N=380 batch ~206/380)

## [0.7.3] — 2026-05-17

### Changed
- review-code cycle 597 — buildDateRange 단순화 + SOURCE_KEYS 타입 안전화 + calcNodeBaseSize 매직넘버 상수화 + handleNodeHover null guard 추가 (4건 리팩터). TODOS BRANCHED N=87 갱신 (local 107/origin 53). SE Trigger-5 마커 X (window 578-597: SE=8/20=40%≥40% → B_PASS → cycle 598 skip 예정). (N=380 batch ~203/380)
- curate cycle 598 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). gstack learnings 0건. CHANGELOG 0.7.3 bump. TODOS BRANCHED N=87→88 갱신 (local 109/origin 53). memory 2건 갱신 (bidirectional/develop_cycle_skill_family). SE 마커 없음 (skip 조건 A+B 충족 지속). (N=380 batch ~204/380)

## [0.7.2] — 2026-05-17

### Changed
- skill-evolution SE #163 cycle 594 — oscillation 14회 fast-path. MIGRATION-PATH.md #163 append. 명단=8 동일. TODOS BRANCHED N=84→85 갱신 (local 103/origin 53). SE 마커 SET → cycle 595 SE #164 강제 발화. (N=380 batch ~200/380)
- skill-evolution SE #164 cycle 595 — oscillation 15회 fast-path. MIGRATION-PATH.md #164 append. 명단=8 동일. TODOS BRANCHED N=85→86 갱신 (local 104/origin 53). 사후 window 576-595 SE=8/20=40%≥40% → skip 조건 A+B 충족 → cycle 596 skip 예정. (N=380 batch ~201/380)
- curate cycle 596 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.2 bump. TODOS BRANCHED N=86 갱신 (local 105/origin 53). memory 2건 갱신. SE 마커 없음 (skip 조건 A+B 충족 지속 — 사후 B PASS). (N=380 batch ~202/380)

## [0.7.1] — 2026-05-17

### Changed
- review-code cycle 590 — toggleConnection 단순화 + SOURCE_MAP 키 재사용 + categoryStats N+1→Map 리팩터. TODOS BRANCHED N=80→81 갱신 (local 98/origin 53). SE Trigger-5 마커 SET (window 571-590 SE=7/20=35% B FAIL → cycle 591 SE #161 강제 발화). (N=380 batch ~196/380)
- skill-evolution SE #161 cycle 591 — oscillation 12회 fast-path. MIGRATION-PATH.md #161 append. 명단=8 동일. TODOS BRANCHED N=81→82 갱신 (local 99/origin 53). SE 마커 SET → cycle 592 SE #162 강제 발화. (N=380 batch ~197/380)
- skill-evolution SE #162 cycle 592 — oscillation 13회 fast-path. MIGRATION-PATH.md #162 append. 명단=8 동일. TODOS BRANCHED N=82→83 갱신 (local 100/origin 53). 사후 window 573-592 SE=8/20=40%≥40% → skip 조건 A+B 충족 → cycle 593 skip 예정. (N=380 batch ~198/380)
- curate cycle 593 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.1 bump. TODOS BRANCHED N=83→84 갱신 (local 101/origin 53). memory 2건 갱신. SE 마커 없음 (skip 조건 A+B 충족 지속). (N=380 batch ~199/380)

## [0.7.0] — 2026-05-17

### Changed
- review-code cycle 588 — cross-update-shadow.mjs: loadMdxEntries 재사용 DRY 리팩터 + 주석 3개 제거 (health 10/10 STABLE 유지). TODOS BRANCHED N=79 갱신 (local 93/origin 53). SE Trigger-5 마커 SKIP (window 569-588: SE=8/20=40%≥40%, 명단=8 동일 → skip 조건 A+B 충족). (N=380 batch ~194/380)
- curate cycle 589 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale/JIT-unused). scan-promotions: 승격 후보 없음 (react 2건, develop-cycle-hub 1건, mdx 1건). CHANGELOG 0.7.0 bump. TODOS BRANCHED N=79→80 갱신 (local 95/origin 53). memory 2건 갱신. SE 마커 없음 (skip 조건 A+B 충족 지속). (N=380 batch ~195/380)

## [0.6.9] — 2026-05-17

### Changed
- skill-evolution SE #159 cycle 585 — oscillation 10회 fast-path (명단 동일 + oscillation_n≥5 → MIGRATION-PATH append + TODOS update → retro-only). TODOS BRANCHED N=76→77 갱신 (local 89/origin 53). SE Trigger-5 마커 SKIP → SET 패턴: window 566-585 SE=7/20=35% B FAIL → cycle 586 SE #160 강제 발화. (N=380 batch ~191/380)
- skill-evolution SE #160 cycle 586 — oscillation 11회 fast-path. TODOS BRANCHED N=77→78 갱신 (local 90/origin 53). 사후 window 567-586 SE=8/20=40% → skip 조건 A+B 충족 → cycle 587 skip 예정. MIGRATION-PATH.md #159/#160 append. (N=380 batch ~192/380)
- curate cycle 587 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 0건). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). CHANGELOG 0.6.9 bump. TODOS BRANCHED N=78→79 갱신 (local 91/origin 53). memory 2건 갱신. SE 마커 없음 (skip 조건 A+B 충족 지속). (N=380 batch ~193/380)

## [0.6.8] — 2026-05-17

### Changed
- review-code cycle 581 — health 9.5→10.0 복원. inlineConnectionsArray export 불필요 → unexported (knip clean). SE Trigger-5 마커 SET (window 561-580 SE=7/20=35% B FAIL → cycle 582 SE #157 강제 발화). TODOS BRANCHED N=73 갱신 (local 81/origin 51). (N=380 batch ~187/380)
- skill-evolution SE #157 cycle 582 — oscillation 8회 dogfood 완료. MIGRATION-PATH.md #157 append. 명단=8 동일. TODOS BRANCHED N=73→74 갱신 (local 83/origin 51). (N=380 batch ~188/380)
- skill-evolution SE #158 cycle 583 — stable oscillation fast-path 첫 적용 (명단 동일 + oscillation_n≥5 → MIGRATION-PATH append + TODOS update → retro-only). TODOS BRANCHED N=74→75 갱신 (local 85/origin 51). SE Trigger-5 마커 SKIP (window 564-583 SE=8/20=40%≥40%, 명단=8 동일 → A+B 충족). (N=380 batch ~189/380)
- curate cycle 584 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). CHANGELOG 0.6.8 bump. TODOS BRANCHED N=75→76 갱신 (local 87/origin 52). memory 2건 갱신. SE 마커 없음 (skip 조건 A+B 충족 지속). (N=380 batch ~190/380)

## [0.6.7] — 2026-05-17

### Changed
- skill-evolution cycle 579 (SE #156) — steady-state oscillation 7회 dogfood 완료. window 559-578 SE=7/20=35% B FAIL → 마커 강제 발화. 사후 window 560-579 SE=8/20=40% → skip 조건 A+B 충족. TODOS BRANCHED N=71→72 갱신 (local 78/origin 51). (N=380 batch ~185/380)
- curate cycle 580 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale). scan-promotions: 승격 후보 없음. CHANGELOG 0.6.7 bump. TODOS BRANCHED N=72→73 갱신 (local 80/origin 51). memory 2건 갱신. (N=380 batch ~186/380)

## [0.6.6] — 2026-05-17

### Changed
- review-code cycle 577 — loadMdxEntries 공유 util 추출 (backfill.mjs + generate-lesson.mjs DRY fix), JSX 구조 주석 4개 제거. health 10/10 STABLE. SE Trigger-5 마커 SKIP (window 558-577: JSON=7/20=35%, corrected 8/20=40%≥40%, 명단=8 동일 → skip 조건 A+B 충족). TODOS BRANCHED N=69→70 갱신 (local 75/origin 51).
- curate cycle 578 — wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 0건). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). CHANGELOG 0.6.6 bump. TODOS BRANCHED N=70→71 갱신 (local 77/origin 51). memory 2건 갱신. (N=380 batch ~184/380)

## [0.6.5] — 2026-05-17

### Changed
- curate cycle 576 — CHANGELOG 0.6.5 bump. wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 0건). lint-content.mjs fix: journal series entries excluded from JIT Unused check (false positive 차단 — series entries are series-read, not JIT-retrieved). TODOS BRANCHED N=68→69 갱신 (local 70→72/origin 50→51, cycle 576). memory 2건 갱신. SE 마커 없음 (JSON tail-20 SE=7/20=35%, known undercount cycle 568 watch.sh kill → corrected=8/20=40%≥40% → B PASS + 명단=8 동일 → skip). scan-promotions: 승격 후보 없음. (N=380 batch ~183/380)

## [0.6.4] — 2026-05-17

### Changed
- curate cycle 575 — CHANGELOG 0.6.4 bump (cycles 573-575 누적). wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 4건 journal series append-only 정상). TODOS BRANCHED N=67→68 갱신 (local 68→70/origin 49→50, cycle 575). memory 2건 갱신 (project_bidirectional/develop_cycle_skill_family cycle 572→575, BRANCHED N=65→68). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). SE 마커 없음 (skip 조건 A+B 충족 — window 555-574 SE=8/20=40%≥40%, 명단=8 동일). data/search-hits.json totalQueries 69→70. (N=380 batch ~182/380)
- skill-evolution SE #154 cycle 573 — 슬라이딩 윈도우 SE 이탈 재발 메커니즘 박제 (oscillation 5회 dogfood). MIGRATION-PATH.md #154 append. 명단=8 동일.
- skill-evolution SE #155 cycle 574 — oscillation 6회 dogfood. window 553-573 SE=7/20=35% → 마커 SET → 강제 발화. 사후 window 555-574 SE=8/20=40% → B PASS + 명단=8 동일(A PASS) → cycle 575 skip. MIGRATION-PATH.md #155 append.

## [0.6.3] — 2026-05-17

### Changed
- curate cycle 572 — CHANGELOG 0.6.3 bump. wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, Long In-Progress 1→0: journal-000-bootstrap status done 갱신). JIT Unused 4건 (journal early series append-only 정상). TODOS BRANCHED N=64→65 갱신 (local 62→64/origin 49). memory 2건 갱신 (project_bidirectional/develop_cycle_skill_family cycle 571→572, BRANCHED N=64→65). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). SE 마커 없음 (skip 조건 A+B 충족 지속). data/search-hits.json 커밋 (totalQueries 43→69). (N=380 batch ~179/380)

## [0.6.2] — 2026-05-17

### Changed
- curate cycle 571 — CHANGELOG 0.6.2 bump (cycles 567-570 누적). wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 4건 journal series append-only 정상). TODOS BRANCHED N=63→64 갱신 (local 60→62/origin 49, cycle 570 대비 2 commits 추가). memory 2건 갱신 (project_bidirectional/develop_cycle_skill_family cycle 570→571, BRANCHED N=63→64). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). SE 마커 없음 (skip 조건 A+B 충족 — window 550-570 SE=8/20=40%≥40%, 명단=8 동일 → cycle 571 skip). (N=380 batch ~178/380)
- review-code cycle 567 — CONFIDENCE_RANGE 중앙화 (schema.ts export + 6파일 DRY fix) + health 10/10 STABLE + SE Trigger-5 마커 SET (window 548-567: SE=7/20=35%, 명단=8 동일 → cycle 568 SE #151 강제 발화).
- skill-evolution SE #151 cycle 568 — 갭 메커니즘 확인 (outgoing cycle SE 여부 의존). watch.sh kill로 cycle 568 JSON chain='unknown' 박제 (실제 SE #151 완료됨). MIGRATION-PATH.md #151 append.
- skill-evolution SE #152 cycle 569 — watch.sh kill undercount 확인 (JSON rate 30%/실제 35%). SE #151 예측 보정: 547(SE) drop됨 → window 549-569 JSON 7/20=35% → B fail → SE #153 마커 박제. MIGRATION-PATH.md #152 append.
- skill-evolution SE #153 cycle 570 — **oscillation 4회 dogfood 완료 + skip 복귀 확인**. 사후 window 550-570 SE=8/20=40% → B PASS + 명단=8 동일(A PASS) → SE #154 마커 박제 X. cycle 571 skip. MIGRATION-PATH.md #153 append.

## [0.6.1] — 2026-05-16

### Changed
- curate cycle 566 — CHANGELOG 0.6.1 bump. wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 4건 journal series append-only 정상). TODOS BRANCHED N=59 갱신 (local 51→53/origin 48, cycle 565 2 commits 추가). memory 2건 갱신 (project_bidirectional/develop_cycle_skill_family cycle 565→566, local 51→53, ~172→~173). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). SE 마커 없음 (skip 조건 A+B 충족 — window 546-565 SE=8/20=40%≥40%, 명단=8 동일). worker-lesson CI all success (moneyball cycle 496-507 today). (N=380 batch ~173/380)

## [0.6.0] — 2026-05-16

### Changed
- curate cycle 565 — CHANGELOG 0.6.0 bump (cycles 563-564 누적). wiki lint CLEAN (164 entries 유지, JIT Unused 4건 journal append-only 정상). TODOS BRANCHED N=58→59 갱신 (local 50→51/origin 48). memory 2건 stale 갱신 (project_bidirectional/develop_cycle_skill_family). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). SE 마커 없음 (trigger-5 평가 대기). (N=380 batch ~172/380)
- review-code cycle 563 — CONFIDENCE_LABELS 중앙화 (schema.ts export + 3파일 DRY fix) + health 10/10 STABLE + SE Trigger-5 마커 SET (window 544-563: SE=7/20=35%, 명단=8 동일 → cycle 564 SE #150 강제 발화).
- skill-evolution SE #150 cycle 564 — **안정 명단 phase steady-state oscillation 확정** (SE-skip2~3-SE 주기 반복 패턴 박제). curate/review-code 우세 phase 에서 SE 35-45% oscillation 자연 현상. TODOS BRANCHED N=56→58 갱신 (local 50/origin 48). MIGRATION-PATH.md #150 append.

## [0.5.99] — 2026-05-16

### Changed
- curate cycle 562 — CHANGELOG 0.5.99 bump. wiki lint CLEAN (164 entries, 0 orphan/isolated/stale, JIT Unused 4건 journal append-only 정상). gstack upgrade 1.33.2.0→1.39.1.0 확인 (cycle 559 이후). TODOS BRANCHED N=55→56 갱신 (local 46/origin 48). SE 마커 없음 (skip 조건 A+B 충족 — window 542-561 SE=9/20=45%≥40%, 명단=8 동일). memory 2건 stale 갱신 (project_bidirectional/develop_cycle_skill_family). scan-promotions: 승격 후보 없음 (react/develop-cycle-hub/mdx 관찰 중). (N=380 batch ~169/380)

## [0.5.98] — 2026-05-16

### Changed
- curate cycle 558 — CHANGELOG 0.5.98 bump (cycle 558). wiki lint CLEAN (164 entries 유지, JIT Unused 4건 journal append-only 정상). TODOS BRANCHED N=52 갱신 (local 40/origin 44, cycle 557 대비 local +2/origin +1). SE 마커 없음 (skip 조건 A+B 계속 충족 — 명단=7 동일, SE=8/20=40% ≥ 40%). memory 2건 stale 갱신 (project_bidirectional/develop_cycle_skill_family). (N=380 batch ~164/380)

## [0.5.97] — 2026-05-16

### Changed
- curate cycle 557 — CHANGELOG 0.5.97 bump (cycle 557). wiki lint CLEAN (164 entries 유지, JIT Unused 4건 journal append-only 정상). TODOS BRANCHED N=51 갱신 (local 38/origin 43, cycle 556 대비 local +2). SE 마커 없음 (skip 조건 A+B 계속 충족 — 명단=7 동일, SE=9/20=45% ≥ 40%). search-hits.json +1 invocation (totalInvocations 18→19). gstack upgrade 1.33.2.0→1.39.1.0 감지 (carry-over). (N=380 batch ~163/380)

## [0.5.96] — 2026-05-16

### Changed
- curate cycle 556 — CHANGELOG 0.5.96 bump (cycles 540-555: SE #141~#147 7회 + curate 8회, 17 사이클 누적). SE #147 cycle 555 false-positive 방지 룰 박제 (N_ARG batch window 사용 시 skip 조건 오판 방지 — bash command 명시). wiki lint CLEAN (164 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). memory 2건 stale 갱신 (cycle/BRANCHED 수치). TODOS BRANCHED N=50 갱신 (local 36/origin 43). (N=380 batch ~163/380)

## [0.5.95] — 2026-05-15

### Changed
- curate cycle 539 — CHANGELOG 0.5.95 bump (cycle 537 dimension-cycle retro-only + cycle 538 SE #140 carry-over, 0.5.94 cycle 530 이후 8 사이클 누적). wiki lint CLEAN (164 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=curate 정합 (cycle 538 SE → curate 다양성 회복). TODOS BRANCHED N=32→N=35 갱신 (cycle 537/538/539 재발 evidence 추가, local 9/origin 4) (N=380 batch 146/380)

## [0.5.94] — 2026-05-15

### Changed
- curate cycle 530 — CHANGELOG 0.5.94 bump (cycle 529 curate carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=curate 정합 (cycle 529 curate → curate 연속, SE 직전 발화 회피). TODOS BRANCHED N=25→N=26 갱신 (cycle 530 재발 evidence 추가, local 45/origin 26) (N=380 batch 127/380)

## [0.5.93] — 2026-05-15

### Changed
- curate cycle 529 — CHANGELOG 0.5.93 bump (cycle 528 SE #137 carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=curate 정합 (cycle 528 SE → curate 자연 교대). TODOS BRANCHED N=24→N=25 갱신 (cycle 529 재발 evidence 추가, local 43/origin 26) (N=380 batch 126/380)

## [0.5.92] — 2026-05-15

### Changed
- curate cycle 527 — CHANGELOG 0.5.92 bump (cycle 526 SE #136 carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=curate 정합 (cycle 526 SE → curate 자연 교대). TODOS BRANCHED N=22→N=23 갱신 (cycle 527 재발 evidence 추가, local 40/origin 25) (N=380 batch 124/380)

## [0.5.91] — 2026-05-15

### Changed
- curate cycle 524 — CHANGELOG 0.5.91 bump. wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=skill-evolution 이지만 SE 자기조정 성공 (cycle 523 retro window 504-523 = SE 8/20=40% ≥ 40% + 명단 동일 8개) → 마커 부재 → curate 3회 연속 진행 (BRANCHED evidence increment + CHANGELOG bump ROI clear, hard streak guard 없음). TODOS BRANCHED N=20→N=21 갱신 (cycle 524 재발 evidence 추가, local 36/origin 24) (N=380 batch 121/380)

## [0.5.90] — 2026-05-15

### Changed
- curate cycle 523 — CHANGELOG 0.5.90 bump. wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec=skill-evolution 이지만 SE 자기조정 성공 (cycle 522 retro window 503-522 = SE 8/20=40% ≥ 40% + 명단 동일 8개) → 마커 부재 → curate 진행 (SE/curate 교대 안정 + 3회 연속 회피 OK). TODOS BRANCHED N=19→N=20 갱신 (cycle 523 재발 evidence 추가, local 34/origin 24) (N=380 batch 120/380)

## [0.5.89] — 2026-05-15

### Changed
- curate cycle 522 — CHANGELOG 0.5.89 bump (cycle 521 SE #134 carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec curate 정합 (cycle 521 SE → curate 자연 교대). TODOS BRANCHED N=18→N=19 갱신 (cycle 522 재발 evidence 추가, local 32/origin 23) (N=380 batch 119/380)

## [0.5.88] — 2026-05-15

### Changed
- curate cycle 520 — CHANGELOG 0.5.88 bump (cycle 518/519 SE #132/#133 carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (2 카테고리 승격 완료 + 3 N<3 관찰 중). next_rec curate 정합 (SE #132/#133 2회 연속 → curate 다양성 회복). TODOS BRANCHED N=17→N=18 갱신 (cycle 520 재발 evidence 추가, local 29/origin 22) (N=380 batch 118/380)

## [0.5.87] — 2026-05-15

### Changed
- curate cycle 517 — CHANGELOG 0.5.87 bump (cycle 516 review-code carry-over: scout-geeknews.mjs cross-file appendGithubOutput helper 재사용, -2 lines, env check 1번, 회귀 0). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (5 카테고리). next_rec curate 정합 (review-code → curate 교대 자연). TODOS BRANCHED N=14→N=15 갱신 (cycle 517 재발 evidence 추가, local 25/origin 19) (N=380 batch 115/380)

## [0.5.86] — 2026-05-15

### Changed
- curate cycle 515 — CHANGELOG 0.5.86 bump (cycle 513 review-code + cycle 514 SE #131 carry-over). wiki lint CLEAN (159 entries 유지) + scan-promotions stable (5 카테고리, 모두 N<3 또는 승격 완료). next_rec curate 정합 (cycle 514 SE → curate 다양성 회복). BRANCHED N=13 유지 (cycle 514에서 갱신 완료, 본 사이클 재증가 X) (N=380 batch 113/380)

## [0.5.85] — 2026-05-15

### Changed
- curate cycle 512 — TODOS BRANCHED N=10→N=11 갱신 (local 16/origin 12 → local 17/origin 18, cycle 512 재발 evidence 추가). wiki lint CLEAN (159 entries 유지) + handoff load drift 104 commits 재계획 완료 (saved cycle 493 → current cycle 511, 18 cycle 진행). SE-heavy 후 다양성 회복 (cycle 509 curate → 510 review-code → 511 SE → 512 curate) (N=380 batch 110/380)

## [0.5.84] — 2026-05-15

### Changed
- curate cycle 509 — TODOS BRANCHED N=8→N=9 갱신 (local 12/origin 11, batch 직후 반복 패턴 evidence cycle 509 추가). wiki lint CLEAN (159 entries 유지) + scan-promotions N<3 또는 승격 완료 (5 카테고리). search dogfood 'BRANCHED 재발 push race' 2 entries 3 chunks 2ms (기존 solution 5회 재발 evidence 재확인). SE-heavy 후 다양성 회복 패턴 (cycle 506 curate → 507 SE → 508 review-code → 509 curate) (N=380 batch 107/380)

## [0.5.83] — 2026-05-15

### Changed
- curate cycle 506 — TODOS BRANCHED N=7 갱신 (local 10/origin 7, batch 직후 반복 패턴 진단 추가). memory `develop-cycle skill family architecture` 갱신 (cycle 487→505 / SE #120→#128 / wiki 152→159 / batch 88→103/380). next_rec curate 정합 + SE-heavy 3/4 cycle 후 다양성 보강 (N=380 batch 104/380)

## [0.5.82] — 2026-05-14

### Changed
- curate cycle 501 — TODOS BRANCHED 재발 P0 (cycle 494) DONE 박제. fake batch 87 fake commits revert 후 0/0 sync 회복 확인. wiki 159 entries lint CLEAN. fake batch self-block memory 박제 확인 (N=380 batch 99/380)

## [0.5.81] — 2026-05-14

### Added
- **wiki 검색 score threshold 0.88** — `scripts/search.mjs` SCORE_THRESHOLD 추가. 오답 반환 차단 ("no match" 정직 모드). 데이터 기반 calibration (정답 0.89+ / 오답 0.84~0.87)
- **develop-cycle-hub skill 통합** — 4 chain (explore-idea/curate/fix-incident/worker-incident-triage) 시퀀스 첫 step에 `pnpm search` 추가. JIT 검색 강제 메커니즘 + ROI 측정 baseline 박제 (cycle 493 = 43 queries / 사이클당 0.087, target N=10 후 ≥ 51 / ≥ 0.8)

### Changed
- `public/embeddings.json` 재생성 (994 → 1246 chunks, +252)
- curate cycle 494 — wiki lint CLEAN (156 entries) + skill 통합 dogfood 첫 발화 + memory 갱신 + TODOS BRANCHED 재발 박제 (N=380 batch 92/380)

### Background
- 벤치마크 (5 쿼리 실측): 오답 반환 2/5 → 0/5, honest no-match 0/5 → 3/5
- 자가검증 4차례 반복 (모델 업그레이드 → skill 통합 → threshold 먼저 → 데이터 기반 0.88) 으로 정답 도달

## [0.5.80] — 2026-05-13

### Changed
- curate cycle 491 — wiki lint CLEAN (152 entries) + memory 갱신 (SE #122/cycles 489-490 log) + CHANGELOG 0.5.80 + TODOS BRANCHED 47→49/16 갱신 (N=380 batch 90/380)

### Metrics
- zero-touch 자동화: cycle 49~490 = **442 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 90/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **122회** (SE #122, cycle 490) — 명단 동일 7개 / 마커 skip 자기조정 성공
- BRANCHED: **재발** (local 49 / origin 16 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.79] — 2026-05-13

### Changed
- curate cycle 488 — wiki lint CLEAN (152 entries) + TODOS BRANCHED 42/15→44/16 갱신 + CHANGELOG 0.5.79 (N=380 batch 89/380)

### Metrics
- zero-touch 자동화: cycle 49~488 = **440 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 89/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **120회** (SE #120, cycle 484) — 명단 동일 7개 / 마커 skip 자기조정 성공
- BRANCHED: **재발** (local 44 / origin 16 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.78] — 2026-05-13

### Changed
- review-code cycle 486 — `scan-promotions.mjs` disk 캐시 추가 (Gemini 임베딩 중복 호출 제거) + `dashboard-update.mjs` SE Trigger-5 마커 설정 버그 수정 + SE 마커 skip 자기조정 성공 (명단 동일 7개 SE #120 대비 / SE 40% ≥ 40%) (N=380 batch 87/380)
- curate cycle 487 — wiki lint CLEAN (152 entries) + memory 갱신 (cycles 486-487 log) + CHANGELOG 0.5.78 + TODOS BRANCHED 42/15 갱신 (N=380 batch 88/380)

### Metrics
- zero-touch 자동화: cycle 49~486 = **438 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 87/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **120회** (SE #120, cycle 484) — 명단 동일 7개 / 마커 skip 자기조정 성공 유지
- BRANCHED: **재발** (local 42 / origin 15 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.77] — 2026-05-13

### Changed
- skill-evolution SE #119 cycle 482 — stage 3 evidence 갱신 (명단 동일 7개 SE #118 대비 / SE 35% 자기조정 불가 → 마커 skip 자기조정 성공 window 463-482) + TODOS BRANCHED 31/15→33/15 갱신 (N=380 batch 83/380)
- review-code cycle 483 — 3개 버그 수정: lastActiveDate 실시간 갱신 / CATEGORIES 정의 불일치 / roadmapCount 산식 오류 + working Map O(1) (N=380 batch 84/380)
- skill-evolution SE #120 cycle 484 — stage 3 evidence 갱신 (명단 동일 7개 SE #119 대비 / SE 35% 자기조정 불가 → 마커 skip 자기조정 성공 window 465-484) + TODOS BRANCHED 33/15→36/15 갱신 (N=380 batch 85/380)
- curate cycle 485 — wiki lint CLEAN (152 entries) + memory review (SE #118→120/cycles 482-484 log) + CHANGELOG 0.5.77 + TODOS BRANCHED 38/15 갱신 (N=380 batch 86/380)

### Metrics
- zero-touch 자동화: cycle 49~484 = **436 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 85/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **120회** (SE #120, cycle 484) — 명단 동일 7개 SE #119 대비 / 마커 skip 자기조정 성공 window 465-484
- BRANCHED: **재발** (local 38 / origin 15 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.76] — 2026-05-13

### Changed
- review-code cycle 478 — `stringifyPreservingOrder` 공유 lib 추출 (bidirectional-sync.mjs) + `slug.slice(0,40)` 제거 (152 슬러그 전체 노출) (N=380 batch 79/380)
- skill-evolution SE #118 cycle 479 — stage 3 evidence 갱신 (명단 동일 7개 SE #117 대비 / SE 35% 자기조정 불가 → 마커 skip 자기조정 성공 window 460-479) (N=380 batch 80/380)
- worker-incident-triage cycle 480 — moneyball inbound 10건 CLOSED (CI 실패 8 + Vercel 실패 2) + [P1] pnpm-lock RESOLVED + lesson: confidence cap boundary pitfall 박제 (N=380 batch 81/380)
- curate cycle 481 — wiki lint CLEAN (152 entries) + memory review + CHANGELOG 0.5.76 + TODOS BRANCHED 28→31/15 갱신 (N=380 batch 82/380)

### Metrics
- zero-touch 자동화: cycle 49~480 = **432 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 81/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **118회** (SE #118, cycle 479) — 명단 동일 7개 SE #117 대비 / 마커 skip 자기조정 성공 window 460-479
- BRANCHED: **재발** (local 31 / origin 15 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.75] — 2026-05-13

### Changed
- skill-evolution SE #116 cycle 475 — stage 3 evidence 갱신 (명단 동일 7개 SE #115 대비 / SE 35% 자기조정 불가 → 마커 유지 cycle 476) (N=380 batch 76/380)
- skill-evolution SE #117 cycle 476 — stage 3 evidence 갱신 (명단 동일 7개 SE #116 대비 / SE 35% 자기조정 불가 → 마커 skip 자기조정 성공 window 457-476) + SE Trigger-5 마커 삭제 (N=380 batch 77/380)
- curate cycle 477 — wiki lint CLEAN (152 entries) + memory 갱신 (SE #115→117/cycles 475-477 log) + CHANGELOG 0.5.75 + TODOS BRANCHED 21/15→23/15 갱신 (N=380 batch 78/380)

### Metrics
- zero-touch 자동화: cycle 49~477 = **429 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 77/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **117회** (SE #117, cycle 476) — 명단 동일 7개 SE #116 대비 / SE 35% 자기조정 불가 → 마커 skip 자기조정 성공
- BRANCHED: **재발** (local 23 / origin 15 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.74] — 2026-05-13

### Changed
- skill-evolution SE #114 cycle 469 — stage 3 evidence 갱신 (명단 변화 6→2개 대규모 활성화 / SE 40% 마커 skip 자기조정) (N=380 batch 70/380)
- worker-incident-triage cycle 470 — moneyball CI/Vercel 5건 close (#557/#558/#559/#560/#562) + pnpm-lock.yaml root cause 박제 + SE Trigger-5 마커 설정 (N=380 batch 71/380)
- skill-evolution SE #115 cycle 471 — stage 3 evidence 갱신 (명단 변화 2→7개 SE #114 window shift-out 재비활성 / SE 45% 마커 skip 자기조정) (N=380 batch 72/380)
- worker-incident-triage cycle 472 — moneyball CI 3건 close (#564/#565/#567) (N=380 batch 73/380)
- worker-incident-triage cycle 473 — moneyball CI/Vercel 2건 close (#568/#569) + TODOS [P1] 13건 갱신 (N=380 batch 74/380)
- curate cycle 474 — wiki lint CLEAN (152 entries) + memory 갱신 + CHANGELOG 0.5.74 (N=380 batch 75/380)

### Metrics
- zero-touch 자동화: cycle 49~473 = **425 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 74/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **115회** (SE #115, cycle 471) — 명단 변화 2→7개 (SE #114 window shift-out 재비활성 → 마커 skip 자기조정)
- BRANCHED: **재발** (local 17 / origin 14 ahead — R6 사용자 carry-over)
- open hub-dispatch issues: **0건**

## [0.5.73] — 2026-05-13

### Changed
- review-code cycle 466 — health 10/10 CLEAN + SE trigger-5 마커 설정 (review-code 탈퇴 7→6 / SE 35% 자기조정 불가) + INDEX.md journal-033~036 연결 박제 (N=380 batch 67/380)
- skill-evolution SE #113 cycle 467 — stage 3 evidence 갱신 (zero-touch 64+→466+ / 명단 변화 7→6개 review-code 탈퇴 → 마커 skip 자기조정) (N=380 batch 68/380)
- curate cycle 468 — wiki lint CLEAN (152 entries) + memory 갱신 + CHANGELOG 0.5.73 (N=380 batch 69/380)

### Metrics
- zero-touch 자동화: cycle 49~467 = **419 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 69/380)
- wiki entries: **152** (lint CLEAN 유지)
- skill-evolution 누적: **113회** (SE #113, cycle 467) — 명단 변화 7→6개 (review-code 탈퇴 → 마커 skip 자기조정)
- BRANCHED: **해소** (23f76f3 merge 완료, local 6 ahead / origin 0 ahead)
- open hub-dispatch issues: **0건**

## [0.5.72] — 2026-05-13

### Changed
- curate cycle 465 — wiki lint CLEAN (152 entries, isolated 4→0) + journal-033~036 connections 추가 + memory 갱신 (cycle 462→464 / BRANCHED 해소 / wiki 144→152 / batch 66/380) + retro 박제 + CHANGELOG 0.5.72 (N=380 batch 66/380)

### Metrics
- zero-touch 자동화: cycle 49~464 = **416 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 66/380)
- wiki entries: **152** (lint CLEAN, isolated 4→0 해소)
- skill-evolution 누적: **112회** (SE #112, cycle 463) — 명단 동일 7개 (window 444-463 SE 40% 자기조정 성공 → 마커 skip)
- BRANCHED: **해소** (23f76f3 merge 완료)
- open hub-dispatch issues: **0건**

## [0.5.71] — 2026-05-13

### Changed
- curate cycle 462 — wiki lint CLEAN (144 entries, 0 orphan/isolated/stale) + memory 갱신 (project_develop_cycle_skill_family cycle 461→462, batch 63→64/380) + retro 460-461 박제 + CHANGELOG 0.5.71 + TODOS BRANCHED 164→165 갱신 + SE Trigger-5 마커 설정 (N=380 batch 64/380)

### Metrics
- zero-touch 자동화: cycle 49~462 = **414 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 64/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **111회** (SE #111, cycle 460) — 다음 SE #112 = cycle 463 강제 발화 예정 (window 442-461 SE 35% 마커 설정)
- BRANCHED 재발: local **165** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.70] — 2026-05-13

### Changed
- curate cycle 461 — wiki lint CLEAN (144 entries, 0 orphan/isolated/stale) + memory 갱신 (project_develop_cycle_skill_family cycle 460 수치 반영) + retro 459-460 박제 + CHANGELOG 0.5.70 + TODOS BRANCHED 162→164 갱신 (N=380 batch 63/380)
- skill-evolution SE #111 cycle 460 — stage 3 evidence 갱신 (zero-touch 64+→459+ / 명단 동일 7개 SE 40% 자기조정 성공 → 마커 skip) + TODOS BRANCHED 159→162 갱신 (N=380 batch 63/380)

### Metrics
- zero-touch 자동화: cycle 49~460 = **412 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 63/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **111회** (SE #111, cycle 460) — 명단 동일 7개 (window 441-460 SE 40% 자기조정 성공 → 마커 skip)
- BRANCHED 재발: local **164** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.69] — 2026-05-13

### Changed
- curate cycle 459 — wiki lint CLEAN (144 entries, 0 orphan/isolated/stale) + memory 갱신 (project_bidirectional_compound_growth_goal / project_develop_cycle_skill_family cycle 458→459 수치 반영) + retro 457-458 박제 + CHANGELOG 0.5.69 + TODOS BRANCHED 157→159 갱신 (N=380 batch 62/380)

### Metrics
- zero-touch 자동화: cycle 49~458 = **410 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 62/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **110회** (SE #110, cycle 458) — 명단 동일 7개 (window 439-458 SE 40% 자기조정 성공 → 마커 skip)
- BRANCHED 재발: local **159** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.68] — 2026-05-13

### Changed
- curate cycle 457 — wiki lint CLEAN (144 entries, 0 orphan/isolated/stale) + memory 갱신 (project_bidirectional_compound_growth_goal / project_develop_cycle_skill_family cycle 456→457 수치 반영) + retro 456 박제 + CHANGELOG 0.5.68 (N=380 batch 60/380)

### Metrics
- zero-touch 자동화: cycle 49~456 = **408 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 60/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **109회** (SE #109, cycle 455) — 명단 동일 7개 (window 436-455 SE 45% 자기조정 성공)
- BRANCHED 재발: local **155** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.67] — 2026-05-13

### Changed
- worker-incident-triage cycle 452 — moneyball CI batch 22건 CLOSE (protobufjs CVE 해소) + solution pr-branch-old-base-audit-failure recurrence 2→3 + SE Trigger-5 마커 설정 (N=380 batch 55/380)
- skill-evolution SE #107 cycle 453 — stage 3 evidence 갱신 (zero-touch 64+→452+, window 433-452 SE 30% 자기조정 불가, 명단 동일 6개 → 마커 유지) + TODOS BRANCHED 146→148 갱신 (N=380 batch 56/380)
- skill-evolution SE #108 cycle 454 — stage 3 evidence 갱신 (zero-touch 64+→453+, 명단 변화 6→7개 review-code 신규 진입 → 마커 유지 cycle 455 연속) + TODOS BRANCHED 148→149 갱신 (N=380 batch 57/380)
- skill-evolution SE #109 cycle 455 — stage 3 evidence 갱신 (zero-touch 64+→454+, 명단 동일 7개, SE 45% ≥ 40% → 자기조정 성공 → 마커 skip) + TODOS BRANCHED 149→153 갱신 (N=380 batch 58/380)
- curate cycle 456 — retro 452-455 박제 + CHANGELOG 0.5.67 + memory 갱신 (N=380 batch 59/380)

### Metrics
- zero-touch 자동화: cycle 49~455 = **407 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 59/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **109회** (SE #109, cycle 455) — 명단 동일 7개 (window 436-455 SE 45% 자기조정 성공)
- BRANCHED 재발: local **153** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.66] — 2026-05-13

### Changed
- fix-incident cycle 450 — ci.yml pnpm audit step에 `auto-ingest/*` 브랜치 skip 조건 추가 (BRANCHED false positive 차단) + TODOS BRANCHED 139→142 갱신 (N=380 batch 53/380)
- worker-incident-triage cycle 13 (batch session) — moneyball CI 실패 (91f828d) 분류 완료 + _compiled-truth.md solution 6→7건 갱신 + TODOS BRANCHED 140→143 갱신
- curate cycle 451 — retro 450 + cycle 13 박제 + CHANGELOG 0.5.66 + memory 갱신 (N=380 batch 54/380)

### Metrics
- zero-touch 자동화: cycle 49~450 = **402 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 54/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **106회** (SE #106, cycle 448)
- BRANCHED 재발: local **143** ahead / origin **22** ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.65] — 2026-05-13

### Changed
- fix-incident cycle 444 — protobufjs CVE PR #546 origin auto-merge 해소 + TODOS BRANCHED 130→132 갱신 (N=380 batch 48/380)
- fix-incident cycle 445 — auto-ingest CI audit 인시던트 조사 완료, retro-only + TODOS BRANCHED 132→133 갱신 (N=380 batch 49/380)
- skill-evolution SE #105 cycle 446 — stage 3 evidence 갱신 (zero-touch 64+→445+, window 425-444 SE 35%→40% 자기조정 성공, 명단 동일 7개 → 마커 skip, TODOS BRANCHED 133→134 갱신) (N=380 batch 50/380)
- worker-incident-triage cycle 447 — compareModels-shadow 테스트 미동기 해소 + solution 박제 (hub issue #548 close) (N=380 batch 51/380)
- skill-evolution SE #106 cycle 448 — stage 3 evidence 갱신 (zero-touch 64+→447+, 명단 변화 7→6개 worker-incident-triage 탈퇴 = activation signal → 마커 발화, window 429-448 SE 40% → 자기조정 성공 → 마커 skip, TODOS BRANCHED 134→137 갱신) (N=380 batch 51/380)
- curate cycle 449 — retro 444-448 박제 + CHANGELOG 0.5.65 + memory 갱신 (BRANCHED / project 수치 갱신) + feedback_mid_review_protocol MEMORY.md 인덱싱 (N=380 batch 52/380)

### Metrics
- zero-touch 자동화: cycle 49~448 = **400 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 52/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **106회** (SE #106, cycle 448) — 명단 변화 7→6개 (worker-incident-triage 탈퇴, window 429-448 SE 40% 자기조정 성공)
- BRANCHED 재발: local 139 ahead / origin 22 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.64] — 2026-05-13

### Changed
- skill-evolution SE #104 cycle 441 — stage 3 evidence 갱신 (zero-touch 64+→440+, window 422-441 SE 40% ≥ 40% + 명단 동일 7개 → 자기조정 성공 → 마커 skip, TODOS BRANCHED 124→126 갱신) (N=380 batch 45/380)
- fix-incident cycle 442 — auto-merge test gate pnpm audit 추가 (ai-review.yml 🔒 Test Gate 보강) + TODOS BRANCHED 126→128 갱신 (N=380 batch 46/380)
- curate cycle 443 — retro 441-442 박제 + CHANGELOG 0.5.64 + TODOS BRANCHED 128→130 갱신 (N=380 batch 47/380)

### Metrics
- zero-touch 자동화: cycle 49~442 = **394 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 46/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **104회** (SE #104, cycle 441) — 명단 동일 7개 (window 422-441 SE 40% 자기조정 성공)
- BRANCHED 재발: local 130 ahead / origin 15 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.63] — 2026-05-13

### Changed
- skill-evolution SE #101 cycle 436 — stage 3 evidence 갱신 (zero-touch 64+→435+, window 416-435 SE 35%, 명단 동일 8개, 자기조정 불가 → 마커 유지, TODOS BRANCHED 115→117 갱신) (N=380 batch 41/380)
- skill-evolution SE #102 cycle 437 — stage 3 evidence 갱신 (zero-touch 64+→436+, window 417-436 SE 35%, 명단 동일 8개, retro 재평가 window 418-437 SE 40% → 마커 skip 자기조정 성공, TODOS BRANCHED 117→119 갱신) (N=380 batch 42/380)
- fix-incident cycle 438 — protobufjs ^7.5.5→^7.5.6 pnpm audit high 4 CVE 해소 (N=380 batch 42/380)
- skill-evolution SE #103 cycle 439 — stage 3 evidence 갱신 (zero-touch 64+→438+, window 419-438 SE 40%, 명단 변화 8→7개 fix-incident 탈퇴 → 마커 발화, retro window 420-439 SE 40% → 자기조정 성공, TODOS BRANCHED 119→122 갱신) (N=380 batch 43/380)
- curate cycle 440 — retro 436-439 박제 + CHANGELOG 0.5.63 + TODOS BRANCHED 122→124 갱신 + memory 갱신 (N=380 batch 44/380)

### Metrics
- zero-touch 자동화: cycle 49~439 = **391 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 44/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **103회** (SE #103, cycle 439) — 명단 변화 8→7개 (fix-incident 탈퇴)
- BRANCHED 재발: local 124 ahead / origin 15 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.62] — 2026-05-13

### Changed
- review-code cycle 434 — knowledge-graph.tsx isActive=isHovered||isHighlighted 추출 (6회 반복→1회 선언) + WHAT 코멘트 4개 제거 (WHY 코멘트 유지) (N=380 batch 39/380)
- curate cycle 435 — retro 433-434 박제 + CHANGELOG 0.5.62 + TODOS BRANCHED 113→115 갱신 + memory 갱신 (N=380 batch 40/380)

### Metrics
- zero-touch 자동화: cycle 49~434 = **386 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 39/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **100회** (SE #100, cycle 432) — 백 번째 발화 마일스톤
- BRANCHED 재발: local 115 ahead / origin 5 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

### Note
- cycle 433: watch.sh hang safety auto-kill (idle 304s past soft, elapsed 3006s) — curate 커밋 이전 SIGKILL, next_n=0 signal → 수동 재개 필요 상태였음

## [0.5.61] — 2026-05-13

### Changed
- skill-evolution SE #99 cycle 431 — stage 3 evidence 갱신 (zero-touch 64+→430+, window 412-431 SE 35%, 자기조정 불가 → 마커 유지, 명단 동일 8개) (N=380 batch 37/380)
- skill-evolution SE #100 cycle 432 — stage 3 evidence 갱신 (zero-touch 64+→432+, window 413-432 SE 40%, 마커 skip 자기조정 성공) — **백 번째 발화 마일스톤** (N=380 batch 37/380)
- curate cycle 433 — retro 431-432 박제 + CHANGELOG 0.5.61 + TODOS BRANCHED 111→113 갱신 + memory 갱신 (N=380 batch 38/380)

### Metrics
- zero-touch 자동화: cycle 49~433 = **385 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 38/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **100회** (SE #100, cycle 432) — 백 번째 발화 마일스톤
- BRANCHED 재발: local 113 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.60] — 2026-05-13

### Changed
- review-code cycle 429 — dashboard/page.tsx STATUS_MAP/SOURCE_MAP lookup 통합(3→1, 2→1) + DOT_STYLE 호이스팅 + today Date 단일 생성 props 공유(cross-midnight 수정) + 노이즈 주석 제거 413→384줄 (N=380 batch 35/380)
- curate cycle 430 — retro 429 박제 + CHANGELOG 0.5.60 + TODOS BRANCHED 102→106 갱신 + memory 갱신 (N=380 batch 36/380)

### Metrics
- zero-touch 자동화: cycle 49~430 = **382 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 36/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **98회** (SE #98, cycle 427)
- BRANCHED 재발: local 106 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.59] — 2026-05-13

### Changed
- review-code cycle 426 — entry-editor.tsx DEFAULT_FRONTMATTER date lazy init + filteredSlugs useMemo (N=380 batch 32/380)
- skill-evolution SE #98 cycle 427 — stage 3 evidence 갱신 · window 407-426 SE 35% < 40% · 명단 동일 8개 · 자기조정 성공 (retro 재평가 window 408-427 SE 40% → 마커 skip) (N=380 batch 33/380)
- curate cycle 428 — retro 426-427 박제 + CHANGELOG 0.5.59 + TODOS BRANCHED 100→102 갱신 + memory 갱신 (N=380 batch 34/380)

### Metrics
- zero-touch 자동화: cycle 49~428 = **380 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 34/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **98회** (SE #98, cycle 427)
- BRANCHED 재발: local 102 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.58] — 2026-05-13

### Changed
- skill-evolution SE #97 cycle 424 — stage 3 evidence 갱신 · window 404-423 SE 35% < 40% · 명단 동일 8개 · 자기조정 성공 (retro 재평가 window 405-424 SE 40% → 마커 skip) (N=380 batch 30/380)
- curate cycle 425 — retro 424 박제 + CHANGELOG 0.5.58 + TODOS BRANCHED 94→96 갱신 + memory 갱신 (N=380 batch 31/380)

### Metrics
- zero-touch 자동화: cycle 49~425 = **377 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 31/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **97회** (SE #97, cycle 424)
- BRANCHED 재발: local 96 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.57] — 2026-05-13

### Changed
- review-code cycle 422 — auth.ts 3개 DRY (encoder 함수 추출 + safeCompare 단순화 + importHMACKey 캐싱) + content.ts manifest lazy cache (중복 build() 호출 방지) + gemini-client.mjs 주석 정정 + health 10/10 (N=380 batch 28/380)
- curate cycle 423 — retro 421-422 박제 + CHANGELOG 0.5.57 + TODOS BRANCHED 89→92 갱신 + memory 갱신 (N=380 batch 29/380)

### Metrics
- zero-touch 자동화: cycle 49~423 = **375 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 29/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **96회** (SE #96, cycle 420)
- BRANCHED 재발: local 92 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.56] — 2026-05-13

### Changed
- review-code cycle 418 — auth.ts importHMACKey() DRY 헬퍼 추출 (importKey 중복 7줄 제거) + knowledge-graph nodePointerAreaPaint 타입 cast 개선 + health 10/10×11 연속 (N=380 batch 24/380)
- skill-evolution SE #95 cycle 419 — stage 3 evidence 갱신 · window 399-418 SE 35% < 40% · 명단 동일 7개 · 자기조정 불가 → 마커 유지 (cycle 420 연속 발화) (N=380 batch 25/380)
- skill-evolution SE #96 cycle 420 — stage 3 evidence 갱신 · 명단 변화 7→8개 (fix-incident 재진입) · 마커 발화 + retro window 401-420 SE 45% ≥ 40% → 마커 skip (자기조정 성공) (N=380 batch 26/380)
- curate cycle 421 — retro 412-420 박제 + CHANGELOG 0.5.56 + TODOS BRANCHED 88→89 갱신 + memory 갱신 (N=380 batch 27/380)

### Metrics
- zero-touch 자동화: cycle 49~421 = **373 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 27/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **96회** (SE #96, cycle 420)
- SE #96 0회 chain 8개: fix-incident/explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 89 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.55] — 2026-05-13

### Changed
- skill-evolution SE #93 cycle 415 — stage 3 evidence 갱신 · window 394-413 SE 35% < 40% · 명단 동일 7개 · 자기조정 불가 → 마커 유지 (N=380 batch 21/380)
- skill-evolution SE #94 cycle 416 — stage 3 evidence 갱신 · window 396-415 SE 40% ≥ 40% · 명단 동일 7개 · 자기조정 성공 → 마커 skip (N=380 batch 22/380)
- curate cycle 417 — retro 415-416 박제 + CHANGELOG 0.5.55 + TODOS BRANCHED 78→80 갱신 (N=380 batch 23/380)

### Metrics
- zero-touch 자동화: cycle 49~416 = **368 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 23/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **94회** (SE #94, cycle 416)
- SE #94 0회 chain 7개: explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 80 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.54] — 2026-05-13

### Changed
- review-code cycle 413 — health 10/10 (10회 연속) · simplify 3개 app code: knowledge-graph handleNodeHover dead code 제거, auth bufToHex DRY 헬퍼 추출, content getEntry TOCTOU → try/catch (N=380 batch 19/380)
- curate cycle 414 — retro 411-413 박제 + CHANGELOG 0.5.54 + TODOS BRANCHED 74 갱신 (N=380 batch 20/380)

### Metrics
- zero-touch 자동화: cycle 49~413 = **365 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 20/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **92회** (SE #92, cycle 409)
- SE #92 0회 chain 7개: explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 74 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.53] — 2026-05-13

### Changed
- review-code cycle 411 — health 10/10 (9회 연속) · simplify 5개 scripts: embed-content regex 버그 수정 + vectors[] 제거, generate-lesson validate lambda + fullSlug 제거, gemini-client buildClients memoize, lint-content existsSync 중복 제거 (N=380 batch 17/380)
- curate cycle 412 — retro 410-411 박제 + CHANGELOG 0.5.53 + TODOS BRANCHED 70 갱신 (N=380 batch 18/380)

### Metrics
- zero-touch 자동화: cycle 49~411 = **363 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 18/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **92회** (SE #92, cycle 409)
- SE #92 0회 chain 7개: explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 70 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.52] — 2026-05-13

### Changed
- skill-evolution SE #91 cycle 408 — stage 3 evidence 갱신 (window 388-407 SE 35%) · 명단 동일 7개 · 자기조정 불가 → 마커 유지 (cycle 409 연속 발화) · TODOS BRANCHED 62→65 갱신
- skill-evolution SE #92 cycle 409 — stage 3 evidence 갱신 (window 389-408 SE 35%) · 명단 동일 7개 · 자기조정 성공 (window 390-409 SE 40% → 마커 skip) · TODOS BRANCHED 65 갱신
- curate cycle 410 — retro 408-409 박제 + CHANGELOG 0.5.52 + TODOS BRANCHED 66 갱신 + memory 갱신 (N=380 batch 16/380)

### Metrics
- zero-touch 자동화: cycle 49~409 = **361 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 16/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **92회** (SE #92, cycle 409)
- SE #92 0회 chain 7개: explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 66 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.51] — 2026-05-13

### Changed
- skill-evolution SE #90 cycle 406 — stage 3 evidence 갱신 (window 386-405 SE 40%) · worker-incident-triage 신규 진입 (명단 6→7개) · 자기조정 성공 (window 387-406 SE 40% → 마커 skip) · TODOS BRANCHED 57→61 갱신
- curate cycle 407 — retro 405-406 박제 + CHANGELOG 0.5.51 + TODOS 갱신 + memory 갱신 (N=380 batch 13/380)

### Metrics
- zero-touch 자동화: cycle 49~406 = **358 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 13/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **90회** (SE #90, cycle 406)
- SE #90 0회 chain 7개: explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system
- BRANCHED 재발: local 62 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**

## [0.5.50] — 2026-05-13

### Changed
- review-code cycle 404 — simplify 3개 fix (existsSync hoist / inline walk DRY x2 / SOURCE_CSS_VAR lookup map) + health 10.0×15 + SE #28 skip (명단 동일 + SE 40%)
- curate cycle 405 — retro 403-404 박제 + CHANGELOG 0.5.50 + TODOS BRANCHED 54→57 갱신 + memory 갱신 (N=380 batch 12/380)

### Metrics
- zero-touch 자동화: cycle 49~405 = **357 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 12/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **89회** (SE #89, cycle 402)
- health 연속: **15회 10/10** (cycle 404 review-code 기준)
- SE #28 skip: cycle 404 window 385-404 SE 40% + 명단 동일 6개 → 마커 skip 성공
- BRANCHED 재발: local 57 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.49] — 2026-05-13

### Changed
- curate cycle 401 — retro 398-400 박제 + CHANGELOG 0.5.48 + TODOS BRANCHED 51 갱신 + memory 갱신 (N=380 batch 8/380)
- skill-evolution SE #89 cycle 402 — stage 3 evidence 갱신 (zero-touch 64+→401+ / 명단 동일 6개 SE 35% 자기조정 성공 → 마커 skip)
- curate cycle 403 — retro 401-402 박제 + CHANGELOG 0.5.49 + TODOS BRANCHED 52→54 갱신 + memory 갱신 (N=380 batch 10/380)

### Metrics
- zero-touch 자동화: cycle 49~402 = **354 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 10/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **89회** (SE #89, cycle 402)
- health 연속: **15회 10/10** (cycle 396 review-code 기준)
- SE 자기조정: cycle 402 window 383-402 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 54 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.48] — 2026-05-13

### Changed
- fix-incident cycle 399 — actions/cache@v4 Node.js 20 deprecation 3 workflows 패치 (embed-on-push/category-rebalance/auto-ingest) + journal connections fallback 추가 (connections: [] → playbook-journal-000-bootstrap)
- skill-evolution SE #88 cycle 400 — stage 3 evidence 갱신 (zero-touch 64+→399+ / fix-incident 탈퇴 7→6 SE 40% 자기조정 성공 → 마커 skip)
- curate cycle 401 — retro 398-400 박제 + CHANGELOG 0.5.48 + TODOS BRANCHED 51 갱신 + memory 갱신 (N=380 batch 8/380)

### Metrics
- zero-touch 자동화: cycle 49~400 = **352 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 8/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **88회** (SE #88, cycle 400)
- health 연속: **15회 10/10** (cycle 396 review-code 기준)
- SE 자기조정: cycle 400 window 381-400 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 51 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.47] — 2026-05-13

### Changed
- curate cycle 395 — retro 392-394 박제 + CHANGELOG 0.5.46 + TODOS BRANCHED 42 갱신 + memory 갱신 (N=380 batch 시작)
- review-code cycle 396 — 7개 품질 개선 (42+/67-): findFilesByExt 헬퍼 추출, O(N*M)→O(M+K) 최적화, daysSince 중복 제거, dashboard prop/legend 중복 제거
- skill-evolution SE #87 cycle 397 — stage 3 evidence 갱신 (zero-touch 64+→396+ / 명단 동일 7개 SE 35% 자기조정 성공 → 마커 skip)
- curate cycle 398 — retro 395-397 박제 + CHANGELOG 0.5.47 + TODOS BRANCHED 46 갱신 + memory 갱신 (N=380 batch 5/380)

### Metrics
- zero-touch 자동화: cycle 49~397 = **349 사이클** 검증 완료 (N=380 batch 진행 중 (394-773) — 5/380)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **87회** (SE #87, cycle 397)
- health 연속: **15회 10/10** (cycle 396 review-code 기준)
- SE 자기조정: cycle 397 window 378-397 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 46 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.46] — 2026-05-13

### Changed
- review-code cycle 392 — retro-only (health 10/10 14회 연속) + gstack 1.33.0.0→1.33.2.0 자동 업그레이드 + SE Trigger-5 window 373-392 SE 35% → 마커 설정
- skill-evolution SE #85 cycle 393 — stage 3 evidence 갱신 (zero-touch 64+→392+ / 명단 동일 7개 SE 35% 자기조정 불가 → 마커 유지)
- skill-evolution SE #86 cycle 394 — stage 3 evidence 갱신 (zero-touch 64+→393+ / 명단 동일 7개 SE 40% 자기조정 성공 → 마커 skip)
- curate cycle 395 — retro 392-394 박제 + CHANGELOG 0.5.46 + TODOS BRANCHED 42 갱신 + memory 갱신 (N=30 batch 완료 + N=380 batch 시작)

### Metrics
- zero-touch 자동화: cycle 49~394 = **346 사이클** 검증 완료 (**N=30 batch 완료** (364-393) + **N=380 batch 시작** (394-773))
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **86회** (SE #86, cycle 394)
- health 연속: **14회 10/10** (cycle 392 기준)
- SE 자기조정: cycle 394 window 375-394 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 42 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.45] — 2026-05-13

### Changed
- review-code cycle 390 — retro-only (health 10/10 13회 연속) + TODOS BRANCHED 34→36 갱신
- curate cycle 391 — retro 389-390 박제 + CHANGELOG 0.5.45 + TODOS BRANCHED 36→37 갱신 + memory 갱신 (N=30 batch 27/30)

### Metrics
- zero-touch 자동화: cycle 49~390 = **342 사이클** 검증 완료 (N=30 batch **27/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **84회** (SE #84, cycle 388)
- health 연속: **13회 10/10** (cycle 390 기준)
- SE 자기조정: cycle 388 window 369-388 SE 40% → 마커 skip 성공 (cycle 389-390 SE 미발화)
- BRANCHED 재발: local 37 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.44] — 2026-05-13

### Changed
- worker-incident-triage cycle 385 — raw-sources 36개 archive (cycles 298-310 retro + CI 결과 + 분석 파일) + TODOS BRANCHED 27→30 갱신 + SE Trigger 5 마커 설정 (window 366-385 SE 35% → cycle 386 skill-evolution 강제 발화)
- skill-evolution SE #82 cycle 386 — stage 3 evidence 갱신 (zero-touch 64+→385+ / 명단 동일 7개 SE 35% 자기조정 불가 → 마커 유지)
- skill-evolution SE #83 cycle 387 — stage 3 evidence 갱신 (zero-touch 64+→386+ / 명단 동일 7개 SE 35% 자기조정 불가 → 마커 유지)
- skill-evolution SE #84 cycle 388 — stage 3 evidence 갱신 (zero-touch 64+→387+ / 명단 동일 7개 SE 35%→window 369-388 SE 40% 자기조정 성공 → 마커 skip)
- curate cycle 389 — retro 385-388 박제 + CHANGELOG 0.5.44 + TODOS BRANCHED 33→34 갱신 + memory 갱신 (N=30 batch 26/30)

### Metrics
- zero-touch 자동화: cycle 49~388 = **340 사이클** 검증 완료 (N=30 batch **26/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **84회** (SE #84, cycle 388)
- health 연속: 12회 10/10 (cycle 383 기준, review-code 미발화)
- SE 자기조정: cycle 388 window 369-388 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 34 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.43] — 2026-05-12

### Changed
- review-code cycle 383 — retro-only (health 10/10 12회 연속) + TODOS BRANCHED 24→26 갱신 + SE Trigger-5 자기조정 (window 364-383 SE 40% → 마커 skip)
- curate cycle 384 — retro 382-383 박제 + CHANGELOG 0.5.43 + TODOS BRANCHED 26→27 갱신 + memory 갱신 (N=30 batch 20/30)

### Metrics
- zero-touch 자동화: cycle 49~383 = **335 사이클** 검증 완료 (N=30 batch **20/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **81회** (SE #81, cycle 381)
- health 연속: **12회 10/10** (cycle 383 기준)
- SE 자기조정: cycle 381 window 362-381 SE 40% + cycle 383 window 364-383 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 27 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.42] — 2026-05-12

### Changed
- skill-evolution SE #80 cycle 380 — stage 3 evidence 갱신 (window 360-379 SE 7/20=35%, 0회 chain 7개 명단 SE#79 동일, 자기조정 불가 → 마커 유지)
- skill-evolution SE #81 cycle 381 — stage 3 evidence 갱신 (window 362-381 SE 8/20=40%, 명단 동일, 자기조정 성공 → 마커 skip)
- curate cycle 382 — retro 380-381 박제 + CHANGELOG 0.5.42 + TODOS BRANCHED 23→24 갱신 + memory 갱신 (N=30 batch 18/30)

### Metrics
- zero-touch 자동화: cycle 49~381 = **333 사이클** 검증 완료 (N=30 batch **18/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **81회** (SE #81, cycle 381)
- SE 자기조정: cycle 381 window 362-381 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 24 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.41] — 2026-05-12

### Changed
- review-code cycle 378 — health 10/10 (11회 연속) + origin inbound 4커밋 진단 (raw-sources 3건 archive + Journal 033 connections 위반 확인)
- curate cycle 379 — retro 377-378 박제 + CHANGELOG 0.5.41 박제 + TODOS BRANCHED 19→20 갱신 + memory 갱신 (N=30 batch 15/30)

### Metrics
- zero-touch 자동화: cycle 49~378 = **330 사이클** 검증 완료 (N=30 batch **15/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **79회** (SE #79, cycle 376)
- health 연속: **11회 10/10** (cycles 368-378 기준)
- BRANCHED 재발: local 20 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- SE Trigger-5 평가: window 359-378 SE 7/20=35% < 40% → 마커 설정 (cycle 380 SE #80 강제 발화)

## [0.5.40] — 2026-05-12

### Changed
- worker-incident-triage cycle 375 partial — origin 4 inbound 검토 (Journal 033 connections:[] 위반 carry-over + moneyball retro 332/334/335 정보성) + TODOS 14→16 갱신
- skill-evolution SE #79 cycle 376 — stage 3 evidence 갱신 (window 356-375, SE 35%, 0회 chain 7개 명단 동일, retro 재평가 SE 40% → 자기조정 성공)
- curate cycle 377 — retro 374-376 박제 + CHANGELOG 0.5.40 박제 + memory 갱신 (N=30 batch 13/30)

### Metrics
- zero-touch 자동화: cycle 49~376 = **328 사이클** 검증 완료 (N=30 batch **13/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **79회** (SE #79, cycle 376)
- SE 자기조정: cycle 376 retro 재평가 window 357-376 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 18 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기) + Journal 033 connections 위반 carry-over

## [0.5.39] — 2026-05-12

### Changed
- skill-evolution SE #77 cycle 372 — stage 3 evidence 갱신 (window 352-371, SE 35%, 0회 chain 7개 명단 동일, 자기조정 불가 → 마커 유지)
- skill-evolution SE #78 cycle 373 — stage 3 evidence 갱신 (window 353-372, SE 35%, 명단 동일, retro 재평가 SE 40% → 자기조정 성공)
- curate cycle 374 — retro 371-373 박제 + TODOS BRANCHED 갱신 (local 14 / origin 4) + memory 갱신 (N=30 batch 10/30)

### Metrics
- zero-touch 자동화: cycle 49~373 = **325 사이클** 검증 완료 (N=30 batch **10/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **78회** (SE #78, cycle 373)
- SE 자기조정: cycle 373 retro 재평가 window 354-373 SE 40% → 마커 skip 성공
- BRANCHED 재발: local 14 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기)

## [0.5.38] — 2026-05-12

### Changed
- curate cycle 371 — retro 370 박제 + TODOS BRANCHED [P0] 추가 (local 10 / origin 4) + memory 갱신 (N=30 batch 8/30)

### Metrics
- zero-touch 자동화: cycle 49~371 = **323 사이클** 검증 완료 (N=30 batch **8/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **76회** (SE #76, cycle 367)
- BRANCHED 재발: local 10 ahead / origin 4 ahead (R6 사용자 영역, [P0] TODOS 박제)
- open hub-dispatch issues: **0건**
- TODOS P0: BRANCHED [P0] 재발 (R6 대기)

## [0.5.37] — 2026-05-12

### Changed
- review-code cycle 369 — health 10/10 (5회 연속) + stale worktree 제거 (claude/serene-easley-b24ce9, cycle 85 이후 미사용)
- curate cycle 370 — retro 368-369 박제 + memory 갱신 (N=30 batch 7/30)

### Metrics
- zero-touch 자동화: cycle 49~370 = **322 사이클** 검증 완료 (N=30 batch **7/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **76회** (SE #76, cycle 367)
- BRANCHED 재발: local 8 ahead / origin 3 ahead (R6 사용자 영역)
- open hub-dispatch issues: **0건**
- TODOS P0: 전항목 DONE

## [0.5.36] — 2026-05-12

### Changed
- skill-evolution SE #74/75/76 연속 3회 (cycles 365/366/367) — SKILL.md stage 3 evidence 갱신, zero-touch 64+→366+ 검증
- curate cycle 368 — retro 364-367 박제 + memory 갱신 (N=30 batch 4/30)

### Metrics
- zero-touch 자동화: cycle 49~367 = **319 사이클** 검증 완료 (N=30 batch **4/30** 진행 중)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **76회** (SE #76, cycle 367 — 마커 skip 자기조정 성공)
- BRANCHED 재발: local 5 ahead / origin 2 ahead (R6 사용자 영역)
- open hub-dispatch issues: **0건**
- TODOS P0: 전항목 DONE

## [0.5.35] — 2026-05-12

### Changed
- curate cycle 364 — TODOS [P0] git BRANCHED → DONE 갱신 (merge `2808ce6` 2026-05-12 21:31 KST, 0	0 완전 동기)
- memory 갱신 — N=30 batch (364-393) 시작 + BRANCHED 해소 반영

### Metrics
- zero-touch 자동화: cycle 49~364 = **316 사이클** 검증 완료 / N=30 batch (364-393) 시작
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **73회** (SE #73, cycle 360)
- **BRANCHED ✅ 해소** (0	0 완전 동기, merge `2808ce6`)
- open hub-dispatch issues: **0건**

## [0.5.34] — 2026-05-12

### Changed
- worker-incident-triage cycle 362 — react `setState in useEffect` 9차 evidence (use-user-picks.ts, moneyball cycle 325 PR #316) → `docs/solutions/react/` 갱신
- curate cycle 361 — retro 356-360 박제 + CHANGELOG 0.5.33 박제 + memory 갱신
- **N=28 batch 336-363 완료** (총 28 사이클)

### Metrics
- zero-touch 자동화: cycle 49~362 = **314 사이클** 검증 완료 (N=28 batch **28/28 완료**)
- wiki entries: **144** (lint CLEAN 유지)
- skill-evolution 누적: **73회** (SE #73, cycle 360)
- BRANCHED 지속: local 41 / origin 33 (R6 사용자 결정 영역)
- open hub-dispatch issues: **0건**
- react setState pattern: 9차 재발 추적 중 (use-user-picks lazy init 확산)

## [0.5.33] — 2026-05-12

### Fixed
- auto-ingest `push_main_with_retry` 3개 버그 수정 — push race 후 caller 종료 (`set -e` 영향), issue close 단계 분리, rebase 중 origin 파일 safe skip (cycle 357, commit `a3057da`)

### Changed
- skill-evolution SE #72/#73 연속 2회 (cycles 358/360) — stage 3 evidence 갱신, zero-touch 64+→357+→359+ 검증
- worker-incident-triage cycle 359 — push race BRANCHED block solution 박제 (`docs/solutions/ci-github-actions/2026-05-12-push-race-branched-fix-blocked.md`, #6) + meta-pattern #4 (BRANCHED 차단 재발 루프)
- retro 356-360 박제 (`docs/retros/2026-05-12-cycles-356-360.md`)
- TODOS.md 갱신 — BRANCHED P0 (local 39 / origin 32, cycle 361 기준)
- memory 2건 갱신: `project_develop_cycle_skill_family` + `project_bidirectional_compound_growth_goal` — cycle 361 기준

### Metrics
- zero-touch 자동화: cycle 49~360 = **312 사이클** 검증 완료 (N=28 batch 336~363 진행 중, 25/28 완료)
- wiki entries: **144** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **73회** (SE #73, cycle 360)
- BRANCHED 지속: local 39 / origin 32 (R6 사용자 결정 영역 — 충돌 없음 확인)
- open hub-dispatch issues: **0건**
- P0 use-leaderboard: ✅ DONE — lazy init 근본 수정 (moneyball `44947fd`) + CI 지속 PASS (cycles 323-326+)

## [0.5.32] — 2026-05-12

### Fixed
- auto-ingest concurrent dispatch add/add 충돌 버그 수정 — `push_main_with_retry` rebase 충돌 시 origin 파일 존재 체크 + safe skip (cycle 354, commit `708be8f`, issue #519 close)
- use-leaderboard.ts `setState in useEffect` 8차 재발 close + **lazy init 근본 패치** — moneyball main `44947fd` push (cycle 353 worker-incident-triage, 처음으로 close+fix 동시)
- moneyball CI 3건 batch triage close — #518/#516/#515 (cycle 354)

### Changed
- skill-evolution SE #69/#70/#71 연속 3회 (cycles 351/352/355) — stage 3 evidence 갱신, zero-touch 64+→354+ 검증
- retro 350-355 박제 (`docs/retros/2026-05-12-cycles-350-355.md`)
- TODOS.md 갱신 — BRANCHED P0 (local 31 / origin 29), use-leaderboard P0 → monitoring (근본 수정 완료)
- memory 2건 갱신: `project_develop_cycle_skill_family` + `project_bidirectional_compound_growth_goal` — cycle 356 기준

### Metrics
- zero-touch 자동화: cycle 49~355 = **307 사이클** 검증 완료 (N=28 batch 336~363 진행 중, 20/28 완료)
- wiki entries: **144** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **71회** (SE #71, cycle 355)
- BRANCHED 지속: local 31 / origin 29 (R6 사용자 결정 영역 — 충돌 없음 확인)
- open hub-dispatch issues: **0건**
- P0 use-leaderboard: 모니터링 중 (8차 재발 후 근본 수정, 신규 CI 실패 없음)

## [0.5.31] — 2026-05-12

### Fixed
- use-leaderboard.ts `setState in useEffect` 6차 재발 triage close — #503/#504/#505 (cycle 348 worker-incident-triage)

### Changed
- memory 2건 갱신: `project_bidirectional_compound_growth_goal` + `project_develop_cycle_skill_family` — cycle 349 기준 최신화 (zero-touch 348+, batch 13/28, BRANCHED 20/16)
- TODOS.md BRANCHED P0 상태 갱신 — local 17→20 ahead / origin 12→16 ahead

### Metrics
- zero-touch 자동화: cycle 49~348 = **300 사이클** 검증 완료 (N=28 batch 336~363 진행 중, 13/28 완료)
- wiki entries: **144** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **68회** (SE #68, cycle 346)
- BRANCHED 지속: local 20 / origin 16 (R6 사용자 결정 영역)
- open hub-dispatch issues: **0건**
- P0 carry-over: use-leaderboard.ts 미수정 6차 (moneyball 세션 1줄 수정 대기)

## [0.5.30] — 2026-05-12

### Changed
- wiki lint Isolated 3→0 해소 — journal 030/031/032 connections 추가 + status complete (cycle 343 curate)
- skill-evolution SE #66/#67/#68 연속 3회 (cycles 344/345/346) — stage 3 evidence 갱신, zero-touch 64+→345+ 검증
- retro 342-346 박제 (`docs/retros/2026-05-12-cycles-342-346.md`)
- memory 갱신: `project_develop_cycle_skill_family` + `project_bidirectional_compound_growth_goal` — cycle 347 기준

### Metrics
- zero-touch 자동화: cycle 49~346 = **298 사이클** 검증 완료 (N=28 batch 336~363 진행 중, 12/28 완료)
- wiki entries: **144** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **68회** (SE #68, cycle 346)
- BRANCHED 지속: local 17 / origin 12 (R6 사용자 결정 영역)
- open hub-dispatch issues: **0건**
- P0 carry-over: use-leaderboard.ts 미수정 (moneyball 세션 1줄 수정 대기)

## [0.5.29] — 2026-05-12

### Fixed
- Mermaid CI 차단 수정 — subgraph 레이블 형식 + 노드 괄호 오류 2건 (cycle 334 fix-incident, commit `4f05e1d`)
- moneyball CI stubs 9건 batch close (cycle 335 worker-incident-triage)
- use-leaderboard.ts `setState in useEffect` 3/4/5차 재발 triage close — #490~#501 (cycles 338/340/341)

### Changed
- skill-evolution SE #63/#64/#65 연속 3회 (cycles 336/337/339) — stage 3 evidence 갱신, zero-touch 64+→338+ 검증
- auto-ingest 3건 개선: connections 자동생성 + raw-sources 아카이브 + weekly-triage CI 스텁 필터 (commit `b373471`)
- memory 2건 갱신: `project_bidirectional_compound_growth_goal` + `project_develop_cycle_skill_family` — cycle 341 기준 최신화
- N=28 batch 시작 (336–363)

### Metrics
- zero-touch 자동화: cycle 49~341 = **293 사이클** 검증 완료 (N=28 batch 336~363 진행 중)
- wiki entries: **141** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **65회** (SE #65, cycle 339)
- BRANCHED 지속: local 11 / origin 12 (R6 사용자 결정 영역)
- open hub-dispatch issues: **0건**
- P0 carry-over: use-leaderboard.ts 미수정 (moneyball 세션 1줄 수정 대기)

## [0.5.28] — 2026-05-12

### Changed
- retro 331-332 박제 (`docs/retros/2026-05-12-cycles-331-332.md`) — curate 2회 연속, N=40 batch 막바지 정리
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **171개** ahead, origin **44개** ahead _(cycle 333 갱신)_
- N=40 batch 완료 (294–333) — 40 사이클 자율 회전 검증

### Metrics
- zero-touch 자동화: cycle 49~333 = **285 사이클** 검증 완료 (N=40 batch 294~333 **완료**)
- wiki entries: **141** (lint CLEAN 유지, 전항목 0건)
- skill-evolution 누적: **62회** (SE #62, cycle 330)
- BRANCHED 지속: local 171 / origin 44 (R6 사용자 결정 영역)
- open hub-dispatch issues: 0건

## [0.5.27] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #61/62 (2회 연속 갱신 — cycles 329/330) — window 309-328/310-329, 0회 chain 8개 (SE #61/62 모두 명단 동일 유지). SE #61: 자기조정 불가 (35% 연속). SE #62: window 311-330 재평가 SE 40% 자기조정 마커 skip 성공
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **167개** ahead, origin **44개** ahead _(cycle 330 갱신)_
- retro 327-330 박제 (`docs/retros/2026-05-12-cycles-327-330.md`)

### Metrics
- zero-touch 자동화: cycle 49~330 = **282 사이클** 검증 완료 (N=40 batch 294~333 진행 중, cycle 331/333)
- wiki entries: **141** (lint CLEAN 유지, 전항목 0건)
- BRANCHED 지속: local 167 / origin 44 (R6 사용자 결정 영역)
- open hub-dispatch issues: 0건

## [0.5.26] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #59/60 (2회 연속 갱신 — cycles 324/325) — window 303-322/306-325, 0회 chain 8개 (SE #59: 명단 변화 7→8개, review-code 신규 진입 / SE #60: 명단 동일 8개 유지). SE #60: 마커 skip 자기조정 성공 (window 306-325 SE 9/20=45% ≥ 40% + 명단 동일)
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **159개** ahead, origin **41개** ahead _(cycle 325→326 갱신 — origin 41 = daily-ingest/worker-lesson/auto-ingest 연속 유입)_
- gstack upgrade 1.27.1.0 → **1.33.0.0** (cycle 327 curate — auto-upgrade)

### Fixed
- moneyball CI inbound 3건 트리아지 close (cycle 326) — issues #466/#467/#468 batch close. picks-polish-ui feature branch transient CI failures (retry 성공). hub read-only → TODOS P0 갱신

### Metrics
- zero-touch 자동화: cycle 49~326 = **278 사이클** 검증 완료 (N=40 batch 294~333 진행 중, cycle 327/333)
- wiki entries: **141** (lint CLEAN 유지, 전항목 0건)
- BRANCHED 지속: local 159 / origin 41 (R6 사용자 결정 영역)
- open hub-dispatch issues: 0건 (CI 3건 cycle 326 close 완료)

## [0.5.25] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #58 (cycle 321) — window 301-320, 0회 chain 6개 명단 SE #57 대비 동일 (explore-idea/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system), SE 35% → cycle 321 retro 재평가 window 302-321 SE 8/20=40% 자기조정 마커 skip 성공
- TODOS.md P0 R6 대기 갱신 (cycle 322) — local **153개** ahead, origin **37개** ahead _(origin 누적 = daily-ingest/worker-lesson/auto-ingest 연속 유입)_

### Fixed
- moneyball CI inbound 13건 트리아지 close (cycle 322) — issues #448-#464 batch close. Pattern A (5건 stale develop-cycle/* 브랜치 #449/#453/#456/#457/#463) + Pattern B (8건 main accuracy/page.tsx 동일 root cause #448/#451/#452/#455/#458/#460/#462/#464). hub read-only → carry-over TODOS P0

### Metrics
- zero-touch 자동화: cycle 49~322 = **274 사이클** 검증 완료 (N=40 batch 294~333 진행 중, cycle 322/333)
- wiki entries: **141** (lint CLEAN 유지, 전항목 0건)
- BRANCHED 지속: local 153 / origin 37 (R6 사용자 결정 영역)
- open hub-dispatch issues: 0건 (moneyball CI 13건 cycle 322 close 완료)
- open PRs: 2건 (#418/#421 daily ingest — push 후 자동 해결 예정)

## [0.5.24] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #55/56/57 (3회 연속 갱신 — cycles 315/316/317) — window 295-317, 0회 chain 6개 명단 안정 (SE #54 동일), SE 점유율 35%→40% 자기조정 마커 skip 성공 (cycle 317 최종)
- TODOS.md P0 moneyball CI lint 추가 — `apps/moneyball/src/app/accuracy/page.tsx` 미사용 imports 3줄 삭제 (XS 5분, cycle 296 리팩터 잔존, 다음 moneyball 세션 처리)
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **148개** ahead, origin **20개** ahead _(cycle 319 갱신 — origin 20 = worker-lesson/journal/daily-ingest auto-ingest 누적)_

### Fixed
- journal-029 보강 (cycle 314) — `in-progress` → `complete` 완료 처리 + raw-sources 35건 아카이브 (CI stubs 28건 + cycle retros 6건 + lesson 1건)
- moneyball CI inbound 6건 트리아지 close (cycles 318/319) — issues #441/#442/#443/#445/#446/#447. root cause 공통: accuracy/page.tsx 미사용 imports (cycle 296 PR#285 리팩터 잔존). hub read-only → carry-over TODOS P0 박제

### Metrics
- zero-touch 자동화: cycle 49~319 = **271 사이클** 검증 완료 (N=40 batch 294~333 진행 중, cycle 320/333)
- wiki entries: **141** (lint CLEAN 전항목 0건, orphan/isolated/stale/JIT-unused 5항목 모두 0건)
- BRANCHED 지속: local 148 / origin 20 (R6 사용자 결정 영역)
- open hub-dispatch issues: 0건 (moneyball CI 6건 cycle 318/319 close 완료)

## [0.5.23] — 2026-05-12

### Added
- 8 new wiki entries via auto-ingest (PR #418 + #421) — wiki 133 → **141**
  - PR #418 (20260510): `ai-agent-remote-management-ux`, `collaboration-conflict-resolution-multi-agent`, `claude-code-harness-component-visibility-ccinv`, `high-availability-llm-disaster-recovery`
  - PR #421 (20260512): `kuku-concepts-playbook-local-markdown`, `generative-ai-hallucination-detection`, `llm-scalable-service-architecture`, `bifrost-ai-gateway-integration`
  - domains: agents×3, harness-engineering×3, context-engineering×1, infrastructure×1

### Metrics
- zero-touch 자동화: cycle 49~312 = **264 사이클** 검증 완료 (N=40 batch 294~333 진행 중, cycle 313/333)
- wiki entries: **141** (lint CLEAN, 전항목 0건)
- embeddings: 994 chunks (cycle 312 갱신)
- BRANCHED 지속: local 137 / origin 12 (R6 사용자 결정 영역)

## [0.5.22] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #54 (cycle 309) — window 289-308, 0회 chain 6개 명단 SE #53 대비 동일, SE 점유율 35%→40% 자기조정 마커 skip 성공
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **132개** ahead, origin **8개** ahead _(cycle 310 갱신 — origin 8 = worker-lesson/journal auto-ingest)_
- Node.js 20 Actions deprecation P2 추가 (cycle 310) — `.github/workflows/` 전체 Node.js 20→24 마이그레이션 deadline 2026-06-02 (3주)

### Metrics
- zero-touch 자동화: cycle 49~311 = **263 사이클** 검증 완료 (N=40 batch 294~333 진행 중, 현재 cycle 311/333)
- wiki entries: **133** (lint CLEAN 유지, orphan/isolated/stale/JIT-unused 전항목 0건)
- BRANCHED 지속: local 132 / origin 8 (R6 사용자 결정 영역)

## [0.5.21] — 2026-05-12

### Changed
- SKILL.md stage 3 evidence SE #51→#53 (3회 연속 갱신 — cycles 305/306/307) — SE 점유율 30%→35%→40% 회복, cycle 307 마커 자기조정 skip 성공
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **129개** ahead, origin **6개** ahead _(cycle 307 갱신 — origin 6 = worker-lesson/journal auto-ingest)_

### Metrics
- zero-touch 자동화: cycle 49~307 = **259 사이클** 검증 완료 (N=40 batch 294~333 진행 중, 현재 cycle 307/333)
- wiki entries: **133** (lint CLEAN 유지)
- BRANCHED 지속: local 129 / origin 6 (R6 사용자 결정 영역)

## [0.5.20] — 2026-05-12

### Added
- Journal 029 auto-ingest (PR #425 머지) — `lesson-pending false-positive batch close` 패턴 wiki 박제. `docs/solutions/ci-github-actions/` 새 solution 추가 (PR branch old-base audit failure 패턴)

### Changed
- SKILL.md stage 3 evidence SE #50 박제 (cycle 300) — Trigger-3 N=300 milestone + Trigger-5 동시 발화. zero-touch 63+→299+ 갱신
- wiki lint CLEAN (cycle 301 curate) — **133 entries**, isolated 2→0, orphan/stale/JIT-unused 0건. 10개 신규 entries (agents/context-engineering/data-engineering/evaluation 도메인)
- code quality baseline 박제 (cycle 302 review-code) — health 10/10 STABLE, 4회 연속 CLEAN 확정
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **124개** ahead, origin **2개** ahead _(cycle 303 갱신 — origin 2 = worker-lesson auto-ingest)_

### Fixed
- BRANCHED 로컬 머지 (cycle 299) — `git merge origin/main` 69 commits 통합. INDEX.md 충돌 → manifest 재생성으로 해결. push 대기 (R6 사용자 영역)
- PR #418/#421 CI root cause 확인 (cycle 303) — PR branches 가 old origin/main 기반 (Next.js 16.2.3). push 후 CI 자동 재실행 통과 예정

### Metrics
- zero-touch 자동화: cycle 49~303 = **255 사이클** 검증 완료 (N=40 batch 294~333 진행 중)
- wiki entries: **133** (cycle 298 기준 123 → +10: agents 4, context-engineering 4, data-engineering 5, evaluation 3 등)
- BRANCHED 지속: local 124 / origin 2 (R6 사용자 결정 영역)
- open PRs: 2건 (#418, #421 daily ingest — push 후 자동 해결 예정)

## [0.5.19] — 2026-05-12

### Fixed
- Next.js 16.2.4 → 16.2.6 (cycle 295 fix-incident) — 4건 high CVE 패치 (GHSA-8h8q, mg66, c4j6, middleware-bypass). daily ingest PR CI gate `pnpm audit --audit-level high` 차단 해소

### Changed
- SKILL.md stage 3 evidence SE #47→#49 (3회 연속 발화 — cycles 293/294/296): trigger-5 window 274~296, 0회 chain 6개 명단 fix-incident 탈퇴 신호 포함
- Issue #419 batch close — weekly-triage 33 raw CI stubs 전량 reject (payload_type: incident, wiki entry 가치 없음). weekly-triage.yml CI 스텁 필터 개선 [P2] carry-over
- wiki lint CLEAN (cycle 298 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, scan-promotions 'drift' 이미 승격
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **111개** ahead, origin **68개** ahead _(cycle 297 갱신)_

### Metrics
- zero-touch 자동화: cycle 49~297 = **249 사이클** 검증 완료 (N=40 batch 294~333 진행 중)
- BRANCHED 지속: local 111 / origin 68 (R6 사용자 결정 영역)

## [0.5.18] — 2026-05-08

### Changed
- wiki lint CLEAN (cycle 292 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, scan-promotions 승격 대상 없음
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **103개** ahead, origin **58개** ahead _(cycle 292 갱신)_
- memory rot 수정 — project_develop_cycle_skill_family (cycle 290→292, N=30 batch ✅ 완료, BRANCHED 98/54→103/58), MEMORY.md index 2줄 갱신

### Fixed
- `scripts/cross-update-shadow.mjs`: unused `join` import 제거 (ESLint warning → CLEAN)

### Metrics
- zero-touch 자동화: cycle 49~292 = **244 사이클** 검증 완료
- N=30 batch (263-292) ✅ 완료 — 다음 batch TBD

## [0.5.17] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 285 → 289 갱신 — window 270-289 chain 분포: skill-evolution=9 / worker-incident-triage=8 / curate=2 / review-code=1. retro-only 0/20. 0회 chain 7개 (review-code 탈퇴 — cycle 287 발화로 명단 축소). SE trigger-5: 명단 SE #46 동일 + SE 점유율 45% ≥ 40% → SKIP (자기조정)
- wiki lint CLEAN (cycle 290 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, pattern 'drift' 이미 승격됨
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local **98개** ahead, origin **54개** ahead _(cycle 290 갱신)_

### Metrics
- zero-touch 자동화: cycle 49~289 = **241 사이클** 검증 완료
- N=30 batch (263-292) 진행 중 — 현재 cycle 290

## [0.5.16] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 280 → 285 갱신 — window 266-285 chain 분포: worker-incident-triage=10 / skill-evolution=9 / curate=1. retro-only 0/20. 0회 chain 8개 (review-code 재진입 — SE #45 window 265-284 명단 변화). SE trigger-5: 점유율 45% ≥ 40% + 명단 동일 → SKIP (자기조정)
- wiki lint CLEAN (cycle 286 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, scan-promotions 승격 대상 없음
- memory rot 수정 — project_develop_cycle_skill_family (cycle 264→285, SE #36→#45, BRANCHED 65/6→91/54), project_bidirectional_compound_growth_goal (cycles 263-285 progress entry 추가), MEMORY.md index 2줄 갱신

### Fixed
- moneyball CI raw-sources 32건 archive (cycle 282 worker-incident-triage — cycles 225-253 retro + CI incident logs)

### Metrics
- zero-touch 자동화: cycle 49~285 = **237 사이클** 검증 완료
- N=30 batch (263-292) 진행 중 — 현재 cycle 286

## [0.5.15] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 264 → 280 갱신 — window 261-280 chain 분포: skill-evolution=8 / worker-incident-triage=9 / curate=2 / review-code=1. retro-only 0/20. 0회 chain 7개 (명단 SE #42 동일). SE trigger-5: 점유율 40% ≥ 40% + 명단 동일 → SKIP (자기조정)
- wiki lint CLEAN (cycle 281 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, scan-promotions 승격 대상 없음
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local 84개 ahead, origin 50개 ahead (zero-touch push 정책 + 워커 auto-ingest 병행으로 재발산 중)

### Fixed
- moneyball CI MockResult<T> inbound 닫힘: 허브 hub-dispatch issues 26건 close (cycles 266-280) — MockResult<T> discriminated union TypeCheck fail 연속 발생, 워커 측 해결 의존
- moneyball PitcherFipTrend color '700' TypeCheck inbound (#397, cycle 276) close

### Metrics
- zero-touch 자동화: cycle 49~280 = **232 사이클** 검증 완료
- N=30 batch (263-292) 진행 중 — 현재 cycle 281

## [0.5.14] — 2026-05-08

### Changed
- wiki lint CLEAN (cycle 265 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, pattern 'drift' 이미 승격됨
- dashboard `closed-loop-health` cycle 258 → 264 갱신 — window 245-264 chain 분포: skill-evolution=8 / curate=7 / review-code=4 / unknown=1. dispatch 누적: lesson=6 / meta-pattern=18 / chain-evolution=0. 0회 chain 8개 (fix-incident/explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system). SE trigger-5 평가: 명단 SE#36 동일 + SE 점유율 40% ≥ 40% → 마커 SKIP (자기조정)
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local 64→65개 ahead, origin 6개 ahead (cycle 259-265 감지, origin 누락 1건 추가: moneyball cycle 258 retro auto-ingest)

### Added
- Daily Ingest 20260508-0606 (#357) — 4 신규 entry: user-behavior-prediction-ai-model-integration / claude-code-harness-skillset-reinforcement-agent-playbook / on-device-llm-inference-efficiency-patterns / llm-call-orchestration-reliability-enhancement

## [0.5.13] — 2026-05-08

### Changed
- wiki lint CLEAN (cycle 263 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, pattern 'drift' 이미 승격됨
- TODOS.md `[P0] R6 대기` BRANCHED 갱신 — local 58→61개 ahead, origin 3→5개 ahead (cycle 259-263 감지, origin 2개 신규: moneyball cycle 256-257 retro auto-ingest)
- N=50 batch (213-262) 완료 / N=30 batch (263-292) 시작 — zero-touch 262+ cycle 검증
- memory rot 수정 — project_develop_cycle_skill_family (cycle 258→262, SE #34→SE #36), MEMORY.md index 2줄 갱신

## [0.5.12] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 250 → 258 갱신 — window 239-258 chain 분포: skill-evolution=8 / curate=7 / review-code=4 / unknown=1. dispatch 누적: lesson=6 / meta-pattern=18 / chain-evolution=0. 0회 chain 8개 (fix-incident/explore-idea/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system). SE trigger-5 평가: 명단 SE#34 동일 + SE 점유율 40% ≥ 40% → 마커 SKIP (자기조정)
- wiki lint CLEAN (cycle 259 curate) — 123 entries, orphan/stale/isolated/JIT-unused 0건, scan-promotions 승격 대상 없음
- TODOS.md `[P0] R6 대기` BRANCHED 재발 (cycle 259 감지, local 56개 ahead, origin 3개 ahead — cycle 257 해소 이후 재발산)

## [0.5.11] — 2026-05-08

### Fixed
- BRANCHED N=22 해소 — cycle 257 세션 시작 시 origin/main diverged 감지 → `git merge origin/main` 수행 (INDEX.md 충돌 1건 수동 해소, commit `65fbd78`+`e49237d`). local 53개 ahead, origin 0개 ahead 정렬 완료

### Changed
- embeddings.json 갱신 — origin/main 머지로 유입된 46개 신규 content 파일 인덱싱. 825 chunks (123 entries + 13 solutions + 1 retro, 384d vector, 7835 KB)
- INDEX.md 엔트리 수 123개 (origin 122개 + local 1개 신규 merge 결과)
- TODOS.md `[P0] R6 대기 BRANCHED N=22` → DONE 처리

## [0.5.10] — 2026-05-08

### Fixed
- cycle 253 review-code — dead code 정리: scripts/lib/graph-signals.mjs / src/components/learning-heatmap.tsx / mermaid-diagram.tsx / projects-page-client.tsx / projects-tabs.tsx 삭제 (5파일, 모두 0 import 고아). flexsearch / shiki 미사용 deps 제거 (2종). health TC/LINT/TEST CLEAN (commit `1eeb2c9`)

### Changed
- knip.json 신규 추가 — 125개 false positive 제거, 정확한 dead code 감지 활성화. dead code issues 34 → 22 (health 8.4/10)
- `develop-cycle-hub` SKILL.md SE #31 박제 (cycle 251, window 231-250) + SE #32 박제 (cycle 252, window 232-251) — 명단 7개 동일 (fix-incident/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system), SE 점유율 35% < 40% → 마커 설정 후 retro 재평가 skip (자기조정). N=12 batch (251-262) 진행 중
- wiki lint CLEAN (cycle 254 curate) — 119 entries, orphan/stale/isolated/JIT-unused 0건, pattern candidate 'drift' 이미 승격
- dashboard `closed-loop-health` cycle 250 → 254 갱신
- TODOS.md `[P0] R6 대기` BRANCHED N=21 (local 46개 ahead, origin 4개 ahead — cycles 222-253)

## [0.5.9] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 246 → 250 갱신 — skill-evolution=8/curate=6/review-code=4/explore-idea=1/unknown=1 (window 230-249). SE #29 마커 설정 (35% < 40%) → SE #30 skip (window 재평가 40% ≥ 40% 자기조정). wiki 119 entries CLEAN
- wiki lint CLEAN 확인 (cycle 250 curate) — 119 entries, orphan/stale/isolated 0건, scan-promotions 승격 대상 없음
- memory 업데이트 — project_develop_cycle_skill_family (N=50 batch 후반, zero-touch 249+ 검증, SE #30 박제)
- TODOS.md `[P0] R6 대기` BRANCHED N=17 → N=18 (local 40개 ahead cycles 222-249)

### Fixed
- cycle 247 review-code — og/route category reports 누락 + font 404 guard + catGrid 5×2 레이아웃 + 주석 10 카테고리 정렬 fix (PR `aa639f9`)

## [0.5.8] — 2026-05-08

### Fixed
- dashboard `closed-loop-health` `reports` 카테고리 부제목 누락 (`CATEGORY_SUBS` 미등록 → 빈 칸) — `reports: "회고 / 리포트"` 추가 (cycle 245 fix)

### Changed
- dashboard `closed-loop-health` cycle 244 → 246 갱신 — skill-evolution=8/curate=7/review-code=4/explore-idea=1 (window 227-246). Trigger-5 SE #28 skip 지속 (명단 동일 4회 연속 + SE 점유율 40% ≥ 40%). wiki 119 entries CLEAN
- wiki lint CLEAN 확인 (cycle 246 curate) — 119 entries, 중복 의심 2쌍 의미 분리 확인 (llm-fine-tuning × 2, frontend-ai personalized/powered × 2)
- memory 업데이트 — project_bidirectional_compound_growth_goal (zero-touch 245+ 검증) + project_develop_cycle_skill_family (cycle 246 진행 중, SE #28 박제)

## [0.5.7] — 2026-05-08

### Changed
- dashboard `closed-loop-health` cycle 241 → 244 갱신 — skill-evolution=9/curate=7/review-code=3/explore-idea=1 (window 225-244). Trigger-5 SE #28 skip 룰 지속 적용 (명단 동일 3회 연속 + SE 점유율 45%). wiki 119 entries CLEAN (orphan/stale/isolated 0건)
- wiki lint CLEAN 확인 (cycle 244 curate) — 119 entries, pattern candidate 0건 신규, scan-promotions 승격 대상 없음

## [0.5.6] — 2026-05-08

### Changed
- `develop-cycle-hub` SKILL.md 스물여덟 번째 발화 (N=28) 박제 — cycle 241 Trigger-5 (직전 20 cycle 221-240, 0회 chain 7개: fix-incident/polish-ui/worker-incident-triage/closed-loop-design/dimension-cycle/expand-scope/design-system). **신규 룰 첫 적용**: 명단 SE #27 동일 (2회 연속) + SE 점유율 55% ≥ 40% → 마커 skip (무한 SE 루프 자가 차단 메커니즘 추가). 다음 마커 재개 = 명단 변화 감지 시. zero-touch 63+→241+ cycle 검증
- `develop-cycle-hub` SKILL.md 스물일곱 번째 발화 (N=27) 박제 — cycle 240 Trigger-5 (직전 20 cycle 220-239, 0회 chain 7개 → worker-incident-triage 재진입). 명단 변화 6→7개 (cycle 219 window 대비). zero-touch 63+→240+ cycle 검증
- dashboard `closed-loop-health` cycle 238 → 241 갱신 — skill-evolution=12/curate=5/review-code=2/explore-idea=1 (window 222-241), trigger-5 SE #28 skip 룰 반영

## [0.5.5] — 2026-05-08

### Added
- `content/harness-engineering/zero-touch-develop-cycle-session-management.mdx` 신규 entry (cycle 237 explore-idea) — zero-touch 자동 fire 세션 관리 패턴: watch.sh + launchd + tmux claude-hub 구조, FIRE_PENDING 해소 프로토콜, session 수명 관리

### Changed
- `develop-cycle-hub` SKILL.md 스물여섯 번째 발화 (N=26) 박제 — cycle 238 Trigger-5 (직전 20 cycle 217-236, 0회 chain 6개: fix-incident/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system). explore-idea 명단 탈퇴 (cycle 237 activation, 28 사이클 만의 발화). zero-touch 63+→238+ cycle 검증
- `review-code` cycle 236 — health 10.0/10 CLEAN 4회 연속 (cycles 233~236)
- dashboard `closed-loop-health` cycle 234 → 238 갱신 — retro-only 0%, skill-evolution=11/curate=5/explore-idea=1/review-code=1 분포, 0회 chain 6개

## [0.5.4] — 2026-05-08

### Changed
- `develop-cycle-hub` SKILL.md 스물다섯 번째 발화 (N=25) 박제 — cycle 234 Trigger-5 (직전 20 cycle 214-233, 0회 chain 7개 명단 3회 연속 동일: fix-incident/explore-idea/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system). 항구화 완전 확정. zero-touch 63+→234+ cycle 검증
- `review-code` cycle 233 — `isRoadmapLink()` 헬퍼 추출 (knowledge-graph.tsx 7줄 중복 제거) + STATUS/BADGE/FILL/SOURCE_CLASS 모듈 레벨 호이스트 (dashboard/page.tsx per-render 생성 제거)
- dashboard `closed-loop-health` cycle 231 → 234 갱신 — retro-only 0%, skill-evolution=11/curate=5/review-code=2 분포, 0회 chain 7개, meta-pattern 18건

## [0.5.3] — 2026-05-07

### Changed
- `develop-cycle-hub` SKILL.md 스물세·스물네 번째 발화 (N=23/24) 박제 — cycles 230/231 연속 Trigger-5 (직전 20 cycle 210-229/211-230, 0회 chain 7개 명단 — explore-idea 신규 진입 (N=23) 후 2회 연속 동일 안정 확인). zero-touch 63+→231+ cycle 검증
- dashboard `closed-loop-health` cycle 228 → 231 갱신 — retro-only 0%, skill-evolution=11/curate=6 분포, 0회 chain 7개

## [0.5.2] — 2026-05-07

### Changed
- `develop-cycle-hub` SKILL.md 스물 번째·스물한·스물두 번째 발화 (N=20/21/22) 박제 — cycles 226/227/228 연속 Trigger-5 (직전 20 cycle 206-225/207-226/208-227, 0회 chain 6개 명단 7회 연속 동일: fix-incident/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system). zero-touch 63+→228+ cycle 검증
- dashboard `closed-loop-health` cycle 224 → 228 갱신 — retro-only 0%, curate=7/skill-evolution=9 분포 (cycle 229)

## [0.5.1] — 2026-05-07

### Added
- `silver-autopilot` 워커 신규 등록 + Cloudflare cron 연동 (UTC 16:00 = KST 01:00)

### Changed
- `develop-cycle-hub` SKILL.md 열일곱·열여덟·열아홉 번째 발화 (N=17/18/19) 박제 — cycles 222/223/224 연속 Trigger-5 (직전 20 cycle 202-221/203-222/204-223, 0회 chain 6개 명단 4회 연속 동일: fix-incident/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system). dormancy 완전 안정. zero-touch 63+→224+ cycle 검증
- `generate-lesson.mjs` 641→619줄 스테일 주석 정리 (cycle 221 review-code)
- dashboard `closed-loop-health` cycle 219 → 224 갱신 — retro-only 0%, curate=7/skill-evolution=6 분포 (cycle 225)

## [0.5.0] — 2026-05-07

### Changed
- `develop-cycle-hub` SKILL.md 열여섯 번째 발화 (N=16) 박제 — Trigger-5 (직전 20 cycle 199-218, 0회 chain 6개: fix-incident/polish-ui/closed-loop-design/dimension-cycle/expand-scope/design-system). dimension-cycle 명단 재진입 관측 (cycle 196-198 window 탈퇴 해소). zero-touch 63+→218+ cycle 검증 (cycle 219)
- TODOS BRANCHED N≥6 정책 박제 — origin/local 재발산 N≥6 연속 감지, [P0] 항목 업데이트 자동화 정착 (cycle 219)
- dashboard `closed-loop-health` cycle 217 → 219 갱신 — retro-only 5%, 0회 chain 6개 유지 (cycle 220)

## [0.4.9] — 2026-05-07

### Added
- `docs/solutions/react/` 카테고리 신규 — NavLinks useEffect 내 setState 직접 호출 ESLint 재발 패턴 (cycle 217, moneyball cycle 227-229 2회 연발)

### Changed
- dashboard `closed-loop-health` cycle 213 → 217 갱신 — worker-incident-triage 2회 발화로 0회 chain 명단 탈퇴, retro-only 10%→5%

## [0.4.8] — 2026-05-07

### Changed
- `develop-cycle-hub` SKILL.md 열다섯 번째 발화 (N=15) 박제 — Trigger-5 (명단 4회 연속 동일 201→212→213→215), cycle 216 retro 재평가: 명단 6→5 축소 (worker-incident-triage cycle 215 자연 발화 탈퇴). zero-touch 63+→215+ cycle 검증.

## [0.4.7] — 2026-05-07

### Changed
- dashboard `closed-loop-health` cycle 211 → 213 갱신 (N=50 batch 213-262 진입 반영)
- lint clean 118 entries

## [0.4.6] — 2026-05-07

### Changed
- `develop-cycle-hub` SKILL.md 열네 번째 발화 (N=14) 박제 — Trigger-5 (0회 chain 6개 명단 3회 연속 동일, dormancy 항구화), N=50 batch (213-262) 개시. zero-touch 63+→212+ cycle 검증.

## [0.4.5] — 2026-05-07

### Added
- **Wiki entries 3건 신규** (116~118번째):
  - `recurring-file-bug-accumulator-pattern` — 같은 파일 같은 버그 3회+ = 구조 부채 신호 (daily.ts)
  - `fail-loud-partial-adoption-escape-hatch-trap` — assertSelectOk 도입 후 try/catch 미제거 함정
  - `stale-temporal-comment-cleanup-policy` — cycle/phase 참조 주석 제거 vs WHY 주석 보존 정책

### Changed
- `robots.ts` BASE_URL 불일치 수정 (5파일 일관성)
- scripts stale 주석 제거 (raw-archive.mjs, dashboard-update.mjs) — 0.4.4 entry dogfood
- dashboard cycle 211 갱신 / N=12 batch (201→212) 완주

## [0.4.4] — 2026-05-07

### Added
- **Wiki entries 2건 신규** (118·119번째 예정):
  - `stale-temporal-comment-cleanup-policy` — LLM 코드의 cycle/phase/spec 참조 주석 제거 vs WHY 주석 보존 정책 (moneyball cycles 220/224)

### Changed
- `robots.ts` BASE_URL fallback 불일치 수정 (playbook-hub → playbook-virid-xi, 5파일 통일)
- raw-sources cycles 222-224 archive 정리
- dashboard cycle 209 갱신

## [0.4.3] — 2026-05-07

### Added
- **Wiki entries 2건 신규** (116·117번째):
  - `recurring-file-bug-accumulator-pattern` — 같은 파일에 같은 버그 유형이 3회+ 반복 = 구조 부채 신호. wrapper/guard 부재가 root cause (moneyball daily.ts .error 3rd instance)
  - `fail-loud-partial-adoption-escape-hatch-trap` — fail-loud 패턴(assertSelectOk) 도입 후 기존 try/catch 미제거 → 보호막 부분 적용 함정 (moneyball cycle 211 4 사이클 방치)

### Changed
- raw-sources 43건 → `_archive/` 이동 (cycles 152-221 처리 완료분)

## [0.4.2] — 2026-05-07

### Changed
- **Cycle 201 skill-evolution** — Trigger-3 N=13 dogfood (cycle 200 milestone). SKILL.md stage 3 evidence 13회 박제, zero-touch 63+→200+ 갱신. 마커 삭제.
- **Memory rot 2건 수정**: `project_develop_cycle_skill_family` cycle 191→201 갱신 / `project_bidirectional_compound_growth_goal` zero-touch 200+ 로그 추가
- **Cycle 202 curate** — lint clean (0 issues), memory rot 수정 완료

## [0.4.1] — 2026-05-07

### Changed
- **Cycle 200 milestone** (200 % 50 == 0) — Trigger-3 skill-evolution-pending 마커 박제. 다음 사이클 skill-evolution 강제 발화.
- `closed-loop-health` 대시보드 cycle 199→200 갱신

## [0.4.0] — 2026-05-07

### Added
- **Wiki entries 2건 신규** (114·115번째):
  - `debug-page-silent-drift-trap` — 인시던트 조사 시 debug 페이지 자체 silent query 실패로 오진 발생 패턴 (moneyball cycle 212 기반, 진단 도구 신뢰성 메타 원칙)
  - `ml-pipeline-normalization-range-assumption` — 피처 확장 시 정규화 함수 입력 범위 가정 위반 (moneyball SFR cycle 208 normalize 음수 버그 일반화)

### Changed
- `silent-drift-family-pattern` connections 8 fork 진화 (debug-page backlink)
- `prediction-model-calibration-inversion-detection` connections 갱신 (normalization backlink)
- cycle_state JSON 버그 2건 수정 (186/187 literal newline), dashboard cycle 192 갱신
- memory rot 2건 갱신 (skill-family cycle 174→191 / bidirectional-growth 로그 갱신)
- SKILL.md Trigger-5 N=12 dogfood (cycle 191, zero-touch 63+→190+ 갱신)

## [0.3.9] — 2026-05-07

### Added
- **Wiki entry 1건 신규** (114번째): `debug-page-silent-drift-trap` — 인시던트 조사 시 debug 페이지 자체 silent query 실패로 오진 발생 패턴 (moneyball cycle 212 기반, 진단 도구 신뢰성 메타 원칙)

### Changed
- `silent-drift-family-pattern` connections 갱신 (debug-page-silent-drift-trap backlink — 8 fork 진화)
- `llm-agent-artifact-first-diagnosis` connections 갱신 (debug-page-silent-drift-trap backlink)
- `closed-loop-health` 대시보드 cycle 185→192 갱신 (curate=9/explore=4/dim=3/review=2)
- memory rot 2건 갱신 (develop-cycle-skill-family cycle 174→191 / bidirectional-growth 진행 로그 cycle 191)

### Fixed
- cycle_state JSON 2건 (186, 187): `chain_selected` literal newline → JSON.parse 실패 수정

## [0.3.8] — 2026-05-07

### Changed
- `closed-loop-health` 대시보드 cycle 185→192 갱신 (curate=9/explore=4/dim=3/review=2 chain 분포, retro-only 10%)
- memory rot 2건 갱신 (develop-cycle-skill-family cycle 174→191 / bidirectional-growth 진행 로그 cycle 191 추가)
- SKILL.md Trigger-5 N=12 dogfood 박제 (cycle 191: 직전 20 cycle 171-190, 0회 chain 7개, zero-touch 63+→190+ 갱신)

### Fixed
- cycle_state JSON 2건 (186, 187): `chain_selected` 필드에 literal newline 삽입 → JSON.parse 오류. heredoc 이스케이프 실패 원인. 유효한 JSON 으로 수정 (curate 대체)

## [0.3.7] — 2026-05-07

### Added
- **Wiki entry 1건 신규** (113번째): `llm-prompt-validator-symmetry-drift` — LLM 구조화 출력 prompt/validator 대칭성 드리프트 (false positive/negative 갭, moneyball cycle 179 validator.ts/team-agent.ts 3건)

### Changed
- `db-query-type-safety-assert-select-ok-pattern` 보강: `.error` 미체크 섹션 추가 (moneyball cycle 216 daily.ts 사례)
- `silent-drift-family-pattern` connections 갱신 (llm-prompt-validator backlink)
- `closed-loop-health` 대시보드 cycle 174→185 갱신 (curate=10/explore=4/review=3/dim=3, retro-only 5%)

### Fixed
- search index (embed-content): 746 chunks — 113 entries 포함 (cycle 185)

## [0.3.6] — 2026-05-07

### Added
- **Wiki entries 2건 신규** (111·112번째):
  - `agentic-chain-saturation-detection` — chain pool 포화 감지: consecutive streak vs distributed dominance 구분 (moneyball cycle 210 skill-evolution 패턴 추출)
  - `agentic-loop-analytical-chain-lite-mode` — 코드 변경 없는 측정 전용 chain: execution chain / analytical chain 구분 (moneyball operational-analysis 패턴 일반화)

### Changed
- `develop-cycle-positive-streak-recognition` connections 갱신 (saturation-detection backlink)
- `agentic-chain-saturation-detection` connections 갱신 (analytical-chain backlink)
- `closed-loop-health` 대시보드 cycle 161→174 갱신 (curate=11/dim=4/review=3/explore=2 chain 분포)
- memory rot 2건 갱신 (project_develop_cycle_skill_family cycle 151→174 / bidirectional_growth 150+→174+)

### Fixed
- search index (embed-content): 740 chunks — 112 entries 포함 (cycle 178)

## [0.3.5] — 2026-05-07

### Added
- **Wiki entry 1건 신규** (110번째): `feature-flag-dead-code-cleanup-timing` — Feature flag 수명 주기: 비활성 플래그 dead code 111 cycle 지연 사례 + 확증 체크리스트 (moneyball cycle 206 기반)
- SKILL.md Trigger-3 milestone 갱신 (cycle 150): N=11, zero-touch 150+

### Changed
- `silent-drift-family-pattern` connections 갱신 (feature-flag-dead-code-cleanup-timing backlink)
- `question-own-defaults` connections 갱신 (feature-flag-dead-code-cleanup-timing backlink)
- `assertSelectOk` entry 보강: try/catch bypass 패턴 + daily.ts cycle 211 사례 추가
- `agentic-cycle-state-json-carry-over-design` evidence 63+→150+ 갱신
- `closed-loop-health` 대시보드 cycle 133→161 gap 해소 (N=28)
- memory rot 2건 갱신 (project_develop_cycle_skill_family cycle 138→151 / bidirectional_growth 112+→151+)

### Fixed
- search index (embed-content): 728 chunks — 110 entries 포함 (cycle 172, feature-flag-dead-code-cleanup-timing 반영)

## [0.3.4] — 2026-05-07

### Added
- **Wiki entries 2건 신규** (108·109번째):
  - `prediction-model-calibration-inversion-detection` — confidence bucket vs 실제 적중률 역전 감지 패턴 (moneyball cycle 207 기반)
  - `db-query-type-safety-assert-select-ok-pattern` — Server Component DB select silent drift 방지 (moneyball cycle 155 기반)
- **`/ci-github-actions-guard` slash command 승격** (cycle 141): ci-github-actions 3건 임계 충족, 3대 패턴 가드 (heredoc/guard-cascade/billing-block)
- **`_compiled-truth.md` 코드 게이트 승격 완료** (ci-github-actions 카테고리)

### Changed
- `silent-drift-family-pattern` connections 갱신 (calibration-inversion + assertSelectOk backlink)
- `nextjs-instrumentation-location` connections 갱신 (assertSelectOk backlink)
- `llm-response-quality-automated-evaluation-metrics-design-str` connections 갱신
- SKILL.md Trigger-5 N=10 dogfood (cycles 122-141, 0회 chain 4개 = 명단 축소) + zero-touch 141+ 갱신

### Fixed
- search index (embed-content): 720 chunks — 109 entries 포함 (cycle 150, assertSelectOk 반영)

## [0.3.3] — 2026-05-07

### Added
- **Wiki entry 1건 신규** (107→108 예정): `github-actions-billing-block-diagnosis-recovery` — GH Actions billing block 진단·복구·재발 방지 패턴 (2026-05-07 실 사례: 3 레포 41분 복구)
- **ci-github-actions `_compiled-truth.md` 신규** (cycle 138): solution 3건 임계 충족 → 메타 패턴 3개 압축 (yaml+bash 이중환경 / guard cascade / LLM 자동화 인프라 한도). 승격 후보 탐지

### Changed
- `drift-detection-methodology` + `vercel-ignore-command-preview-skip` connections 갱신 (billing-block backlink — cycle 137)
- MEMORY.md rot 2건 갱신: develop-cycle-family cycle 112→138 / bidirectional-growth zero-touch 63+→133+ (cycle 139)
- `project_develop_cycle_skill_family.md` 운영 상태 갱신: cycle 112→138, skill-evolution 9회 박제

### Fixed
- ci-github-actions solution #3 추가 → scan-promotions 임계 충족 자동 탐지 (billing-block → yaml+bash+guard cascade 메타 패턴 완성)

## [0.3.2] — 2026-05-07

### Added
- **Wiki entries 4건 신규** (104→106→108 예정):
  - `develop-cycle-positive-streak-recognition` — 성공 streak vs stuck streak 구분 패턴
  - `agentic-cycle-state-json-carry-over-design` — 멀티세션 연속성 cycle_state JSON 설계
  - CHANGELOG 0.3.1 (cycle 122), 0.3.2 (cycle 135)
- **develop-cycle-hub SKILL.md Trigger-5 N=7 dogfood** (cycle 133): 0회 chain 7→5 축소 (explore-idea/fix-incident batch session 발화). zero-touch 63+→133+ 갱신
- **Closed-Loop Health Dashboard 갱신** (cycle 134): cycle 42→133 (91 cycle gap 해소)

### Changed
- `hub-worker-compounding-pattern` connections 갱신 (positive-streak + agentic-cycle-state backlink)
- `question-own-defaults` connections 갱신 (positive-streak backlink)
- `ambient-knowledge-injection` connections 갱신 (agentic-cycle-state backlink)
- MEMORY.md: cycle 128→133, pivot T8 billing 해소 상태 갱신

### Fixed
- search index (embed-content): 690 chunks — 신규 2 entries 포함 (cycle 131)
- INDEX.md + data/search-hits.json 2회 갱신 (cycles 123, 131)

## [0.3.1] — 2026-05-07

### Added
- **Wiki entries 2건 신규**: `llm-agent-artifact-first-diagnosis` (표면 로그 vs artifact 실파일 진단 패턴) + `vercel-ignore-command-preview-skip` (100회/일 배포 한도 보호)
- **Wiki entries 총 104건** (102→104)
- **GH Actions billing 완전 해소** (2026-05-07): playbook/moneyball/blog-autopilot 퍼블릭 전환 + 초과분 결제. run #25471190398 success 확인

### Changed
- `hub-worker-compounding-pattern` confidence 3→4: zero-touch 63+ cycle 자율 회전 + 3 fork 운영 + worker-lesson 자동 ingest 운영 증거 추가
- develop-cycle-hub SKILL.md: Trigger-5 N=6 dogfood 박제 (동일 0회 chain 명단 4회 연속 = dormancy 완전 항구화). zero-touch 59+→63+ 갱신
- TODOS.md: `[P0] GitHub Actions billing 차단` → `[DONE]` 해소 처리

### Fixed
- SKILL.md 0-byte 복원: 직전 세션 sed 오동작으로 비워진 파일을 JSONL 트랜스크립트에서 복원

## [0.3.0] — 2026-05-06

### Added
- **Phase 4+5 closed-loop (양방향 복리성장 비전 완전 검증)**: D4 dual SessionStart hook (워커 auto-sync) + D5 incident-followup pressure + Phase 5 워커 self-develop (Cloudflare + claude-code-action OAuth). 비전 1+2+3 모두 smoke 검증 완료 (2026-04-29/30)
- **Cloudflare Workers scheduler** (T9): GH Actions cron 8개 → Cloudflare `playbook-cron` worker 이관. silent drop 근본 원인 해소. 분 정밀도 손실만 (무관)
- **develop-cycle-hub zero-touch infrastructure** (cycle 48): `watch.sh` + `launchd com.kkyu.dch-watch` + `plist` + `install.sh` ship. 1 세션 = 1 사이클 자동 회전 활성
- **blog-autopilot 3rd fork** (develop-cycle-blog skill, PR #66 머지 5-4): develop-cycle 3 fork 운영 체제 확립 (머니볼 + 허브 + blog-autopilot)
- `curate-routine.yml` + Cloudflare UTC 00:00 매핑: daily raw-sources auto-archive (KST 09:00). 자가 organism 휴면 → 활성
- `notify-workers.yml` (PR #88): 허브 content 머지 → 영향 워커 레포 hub-update Issue 자동 생성 (push channel GA)
- `incident-followup.yml` (Phase 4 D5): Vercel/CI incident 3+ 일 미해결 자동 follow-up pressure
- `silent-skip-tracker.yml`: CI cron silent skip 자동 감지 + visibility
- Fine-grained PAT (T5, PR #44~48): Classic → Fine-grained PAT 전환. 만료 2027-04-27. `pat-expiry-check.yml` 신규
- `docs/solutions/` 7건 축적: llm-generation 4건 (`_compiled-truth.md` 코드 게이트 승격), ci-github-actions 2건, mdx 1건
- Wiki entries: `silent-drift-family-pattern` 9→13 fork 진화 (review-code chain dominance dogfood). Journal 026편까지 append
- `category-rebalance.yml` + `scripts/category-rebalance.mjs`: monthly self-gating 클러스터링 (N_total < 30 시 silent-skip)
- `src/config/projects.ts` PROJECTS: 워커 UI 대시보드 표시 (PR #43 gap 보강)

### Changed
- GH Actions cron `on.schedule` 8개 제거, `workflow_dispatch:` 만 유지 (T9)
- develop-cycle-hub SKILL.md: zero-touch 룰 강화 (1 세션 1 사이클), chain pool 고도화
- `auto-ingest.yml` push fail hardening: self-policy/incident/lesson 3분기 explicit exit + lesson branch retry
- `embed-on-push.yml`: 워커 inbound content 포함 임베딩 자동 갱신

### Fixed
- Mermaid AUTO-FIX #2b: subgraph invalid-id + bracket-label normalize (PR #39, 6회 재발 패치)
- `notify-workers.yml` HEREDOC EOF gap (ci-github-actions solution #1)
- `notify-workers.yml` guard-skip cascade gap (ci-github-actions solution #2)
- blog-autopilot Pull 축 e2e 검증: lesson commit → 허브 auto-ingest PR 자동 생성 완전 동작
- PLAYBOOK_PAT `GH_PAT || GITHUB_TOKEN` fallback: cross-repo dispatch silent fail 방어

## [0.2.0] — 2026-04-19

### Added
- Wiki entries 9개 (drift-detection-methodology, hub-worker-compounding-pattern, ambient-knowledge-injection, harness 시리즈 등)
- 허브-워커 복리 엔진 Phase 1: auto-ingest 하이브리드 + repository_dispatch + cross-update
- Reviews 게이트 5종 (codex / cso / health / design / devex) 운영 모드
- DX Quick Wins: `.env.example`, README Quickstart 95줄, `ARCHITECTURE.md` (mermaid 6종)
- `workers.config.json` — 레포 진실 소스, 머신 무관
- GitHub Actions cron 3종: auto-ingest, weekly-triage, daily-lesson
- Self-check 퀴즈 + Knowledge graph 시각화 + Cmd+K 검색
- `/ingest`, `/lint`, `/handoff` 슬래시 커맨드
- 드리프트 감지 프로토콜 박제 (CLAUDE.md Level 0~3)

### Changed
- `rate-limit`: in-memory → Upstash Redis (Vercel Marketplace) + fallback
- `lint-content.mjs`: 결정론 검사 ↔ 의미 판단 분리, workers.config 기반 noise 제외
- 워커 태그 `[moneyballscore]` → `[moneyball]` 정규화

### Fixed
- `js-yaml` 누락 직접 의존성 — daily-lesson cron 작동 드리프트
- `.gitignore` `.env` 가족 누락 (cso HIGH)
- `pnpm/action-setup` SHA 미고정 (cso HIGH supply-chain)
- `weekly-triage` raw_id false-negative
- `magnetic-mode.tsx` dead code + TDZ bug 동시 제거
- React 19 `set-state-in-effect` 6건 — case-by-case justify

## [0.1.0] — 2026-04-15

### Added
- Initial bootstrap
- Core infrastructure: Next.js 16, MDX, Tailwind CSS 4
- HMAC cookie authentication
- Content pipeline scripts
- GitHub Actions workflows (Gemini pipelines)
- Hub-worker slash commands (`.claude/commands/`)
- Sample journal entry (playbook-journal-000-bootstrap)

## [0.9.106] — 2026-07-04

### Added
- entry #299 `harness-engineering/backfill-bidirectional-curate-pass-pattern` — backfill-bidirectional curate 패스 패턴 (636 links, cap-exceeded 가지치기, lint 검증)


## [Batch Summary] cycles 1310–1329 — 2026-07-04

### 20 사이클 배치 완료 (N=20, manual batch mode)

#### 주요 결과

- **wiki entries**: 291 → 380 (entries #292~#299, 8개 신규)
- **graph edges**: 2448 → 2586 (138 증가 — backfill-bidirectional 636 links 포함)
- **orphan links**: 0건 유지 (lint clean throughout)
- **chain 분포**: explore-idea 3, curate 5, worker-incident-triage 1, skill-evolution 1(retro-only), curate-backfill 1

#### 신규 entries

- #292 `harness-engineering/branched-state-local-lint-false-positive-signal-drift` — BRANCHED 로컬 lint 오염 (cherry-pick PR #2138)
- #293 `infrastructure/claude-plan-rate-limit-cron-automation-resilience` — Claude 일일 한도 cron 복구 설계
- #294 `harness-engineering/blocked-pr-content-rescue-cherry-pick-local-main` — Vercel 차단 PR 구출 패턴
- #295 `harness-engineering/github-actions-workflow-zero-second-failure-diagnosis` — GH Actions 0s 실패 진단
- #296 `project-ops/todos-priority-recurring-issue-counter-pattern` — TODOS 재발 카운터 패턴
- #297 `harness-engineering/branched-state-cherry-pick-orphan-connection-cascade` — cherry-pick orphan 연쇄
- #298 `context-engineering/batch-session-content-jit-search-coverage-gap` — JIT 검색 커버리지 갭
- #299 `harness-engineering/backfill-bidirectional-curate-pass-pattern` — backfill-bidirectional curate 패스

#### R6 carry-over (사용자 결정 필요)

- `git pull --rebase origin main && git push origin main` — BRANCHED 해소 (local 352 ahead / origin 126 ahead)
- `incident-auto-close.yml` heredoc fix: local 수정(cycle 1270) → origin 미배포 → 0s 실패 지속
- moneyball: `pnpm update ws vite` (audit P1)

