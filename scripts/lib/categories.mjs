/**
 * Category 단일 원천 — scripts/ 쪽.
 *
 * ⚠️ SYNC WITH `src/lib/schema.ts` CATEGORIES.
 * TS type narrowing 보존을 위해 양쪽에 유지. vitest 가 배열 동일 검증.
 *
 * 왜 여기: scripts/coverage-analyzer, scout, generate-lesson 등 JS ESM 코드가
 * TS import 를 피하고 단일 원천 보장하기 위함.
 */

export const CATEGORIES = [
  "prompt-engineering",
  "context-engineering",
  "harness-engineering",
  "agents",
  "evaluation",
  "infrastructure",
  "frontend-ai",
  "project-ops",
  "data-engineering",
  "android-ai",
  "reports",
];

/**
 * 지식 글을 만들 수 있는 카테고리 — reports 제외.
 * reports/ 는 주간 리포트·회고 스냅샷 폴더라 생성기(scout·gap-pull·manual 생성)의 출력 대상이 아니다.
 * cycle 1842: scout 의 category enum 이 CATEGORIES 전체여서 Gemini 가 "리포팅" 주제 기사를 reports 로 분류
 * (llm-enhanced-project-reporting-data-driven-insights), gap-pull 도 1841 전까지 같은 폴더에 15편을 만들었다.
 * 그 글들은 reports/ 를 건너뛰는 본문 중복 비교·연결 후보·커버리지 집계에서 모두 빠진다.
 */
export const NON_KNOWLEDGE_CATEGORIES = new Set(["reports"]);
export const KNOWLEDGE_CATEGORIES = CATEGORIES.filter((c) => !NON_KNOWLEDGE_CATEGORIES.has(c));

export const CATEGORY_LABELS = {
  "prompt-engineering": "Prompt Engineering",
  "context-engineering": "Context Engineering",
  "harness-engineering": "Harness Engineering",
  agents: "Agents",
  evaluation: "Evaluation",
  infrastructure: "Infrastructure",
  "frontend-ai": "Frontend + AI",
  "project-ops": "Project Ops",
  "data-engineering": "Data Engineering",
  "android-ai": "Android AI",
  reports: "Reports",
};
