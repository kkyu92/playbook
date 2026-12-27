import { z } from "zod";

// ⚠️ SYNC WITH scripts/lib/categories.mjs — vitest (Task 7) 가 배열 일치 검증.
// 양쪽 유지 이유: TS type narrowing (Category union) 보존 + JS scripts 의
// 단일 원천 참조 동시에 달성. 추가/삭제 시 두 파일 같이 수정.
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
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CONFIDENCE_LABELS = ["", "들어봤다", "이해했다", "적용했다", "깊이 안다", "가르칠 수 있다"] as const;
export const CONFIDENCE_RANGE = [1, 2, 3, 4, 5] as const;

export const CATEGORY_LABELS: Record<string, string> = {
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

// 시리즈(frontmatter `series` 필드) 라벨/아이콘. 사이드바 sub-group 헤더에 사용.
// 새 시리즈 추가 시 여기에 한 줄 추가하면 사이드바가 자동으로 그룹화한다.
export const SERIES_LABELS: Record<string, { label: string; icon: string }> = {
  "playbook-journal": { label: "Playbook Journal", icon: "📓" },
};

// 카테고리 색 HEX (다크 기준). CSS 변수를 못 읽는 곳 전용 — 캔버스(지식 그래프)·OG 이미지.
// 화면(DOM) 에서는 아래 categoryColor() 를 쓴다 (라이트 테마에서 어두운 값으로 바뀜).
// ⚠️ SYNC WITH src/app/globals.css `--cat-<slug>` — tests/category-colors-sync.test.ts 가 일치 검증.
export const CATEGORY_COLORS: Record<string, string> = {
  "prompt-engineering": "#ffd700",
  "context-engineering": "#00bfff",
  "harness-engineering": "#ff4757",
  agents: "#00ff88",
  evaluation: "#ccff00",
  infrastructure: "#708090",
  "frontend-ai": "#ffa07a",
  "project-ops": "#ff6348",
  "data-engineering": "#ff69b4",
  "android-ai": "#3ddc84",
  reports: "#9ca3af",
};

/** DOM 용 카테고리 색 — 테마를 따르는 CSS 변수 참조. 색이 없는 카테고리(journal 등)는 undefined. */
export function categoryColor(category: string): string | undefined {
  return Object.hasOwn(CATEGORY_COLORS, category) ? `var(--cat-${category})` : undefined;
}

// 사이드바용 카테고리 그룹. 엔트리 수가 늘어나면서 10 카테고리가 한꺼번에 펼쳐지면
// 시각적으로 힘들어서 상위 그룹(서브메뉴)으로 묶는다. 그룹 자체도 접이식.
export const CATEGORY_GROUPS: Array<{
  key: string;
  label: string;
  categories: Category[];
}> = [
  {
    key: "methodology",
    label: "AI 엔지니어링 방법론",
    categories: ["prompt-engineering", "context-engineering", "harness-engineering"],
  },
  {
    key: "system",
    label: "시스템 & 에이전트",
    categories: ["agents", "evaluation"],
  },
  {
    key: "ops",
    label: "운영 & 인프라",
    categories: ["project-ops", "infrastructure", "data-engineering"],
  },
  {
    key: "applications",
    label: "응용",
    categories: ["frontend-ai", "android-ai"],
  },
  {
    key: "meta",
    label: "회고 & 리포트",
    categories: ["reports"],
  },
];

const quizQuestionSchema = z.object({
  question: z.string(),
  choices: z.array(z.string()).min(2),
  answer: z.number().int().min(0),
  explanation: z.string().optional(),
});

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const frontmatterSchema = z.object({
  title: z.string(),
  category: z.enum(CATEGORIES),
  date: z.string(),
  tags: z.array(z.string()),
  confidence: z.number().int().min(1).max(5).default(1),
  connections: z.array(z.string()).default([]),
  status: z.enum(["draft", "in-progress", "complete", "archived"]).default("draft"), // archived = 중복/통합 산물 — JIT 검색·프로덕션 그래프 제외
  description: z.string(),
  type: z.enum(["entry", "til"]).default("entry"),
  // SERIES_LABELS 에 있는 이름만 — 사이드바가 이 값으로 묶고 라벨을 찾는다 (cycle 1956)
  series: z.string().refine((k) => Object.hasOwn(SERIES_LABELS, k), "series must be a key of SERIES_LABELS").optional(),
  quiz: z.array(quizQuestionSchema).optional(),
  workers: z.array(z.string()).default([]),
  raw_source: z.string().optional(), // auto-ingest 가 박은 raw 파일 경로 — weekly-triage 가 grep 기준으로 사용
  last_verified: z.string().optional(), // 마지막 실전 검증 날짜. 없으면 date 로 fallback. lint stale 기준.
  source_url: z.string().optional(), // 외부 원문 링크 (scout 기사). 사실 확인 근거 — 없으면 출처 검증 불가 (cycle 1646 CVE 사례)
  source: z.enum(["scout", "gap-pull", "manual"]).default("manual"), // entry 생성 기원. scout=긱뉴스 외부 주입, gap-pull=커버리지 갭 채움, manual=수동 작성
});

export type Frontmatter = z.infer<typeof frontmatterSchema>;

export interface WikiEntry {
  slug: string;
  frontmatter: Frontmatter;
  content: string;
}

export interface ContentManifest {
  entries: Array<{
    slug: string;
    frontmatter: Frontmatter;
  }>;
  graph: {
    nodes: Array<{
      id: string;
      label: string;
      category: string;
      confidence: number;
      description: string;
      type?: "roadmap";
    }>;
    edges: Array<{
      source: string;
      target: string;
    }>;
  };
  streak: {
    current: number;
    longest: number;
    lastActiveDate: string | null;
  };
  dailyEntries: Record<string, number>;
  stats: {
    totalEntries: number;
    totalComplete: number;
    avgConfidence: number;
    categoryStats: Record<string, { count: number; avgConfidence: number; complete: number }>;
    weeklyStats: Array<{ week: string; count: number; startDate: string; endDate: string }>;
    recentEntries: Array<{ slug: string; title: string; date: string; category: string }>;
    roadmapCount: number;
  };
}
