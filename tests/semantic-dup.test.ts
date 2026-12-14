import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import matter from "gray-matter";
// .mjs 단일 원천 — JS file
import {
  tokenize,
  buildVectors,
  cosine,
  findSemanticDuplicatePairs,
  rankByMergeLikelihood,
  describePair,
} from "../scripts/lib/semantic-dup.mjs";
import { findMdxFiles } from "../scripts/lib/fs-helpers.mjs";

const e = (slug: string, title: string, body = "", extra: Record<string, unknown> = {}) => ({
  slug,
  frontmatter: { title, ...extra },
  body,
});

describe("tokenize", () => {
  it("영문 3자+ 단어 + 한글 bigram, 범용어·코드 펜스 제외", () => {
    const t = tokenize("LLM agent retry 재시도\n```py\nsecret_code()\n```");
    expect(t).toEqual(["retry", "재시", "시도"]);
  });
  it("한 글자 한글은 bigram 없음", () => {
    expect(tokenize("및 retry")).toEqual(["retry"]);
  });
});

describe("buildVectors / cosine", () => {
  it("L2 정규화 — 자기 자신 코사인 1", () => {
    const [v] = buildVectors([e("a/x", "retry backoff"), e("a/y", "cache layer")]);
    expect(cosine(v, v)).toBeCloseTo(1, 6);
  });
  it("모든 문서에 공통인 토큰만 있으면 빈 벡터 (idf 0)", () => {
    const vs = buildVectors([e("a/x", "retry"), e("a/y", "retry")]);
    expect(vs[0].size).toBe(0);
    expect(cosine(vs[0], vs[1])).toBe(0);
  });
});

describe("findSemanticDuplicatePairs", () => {
  const entries = [
    e("agents/error-recovery", "도구 호출 오류 복구 재시도 백오프", "## 재시도 정책\n지수 백오프 circuit breaker"),
    e("evaluation/retry-resilience", "API 재시도 백오프 복구 설계", "## 백오프\n지수 백오프 circuit breaker 재시도"),
    e("frontend/dark-mode", "다크 모드 토큰 색상 대비", "## 색상\n테마 토큰 contrast palette"),
    e("frontend/theme-tokens", "테마 색상 토큰 시스템", "## 팔레트\n다크 모드 palette contrast"),
    e("data/etl", "배치 적재 파이프라인 스케줄", "## 적재\nwarehouse partition"),
  ];

  it("카테고리 달라도 상호 최근접이면 잡는다", () => {
    const pairs = findSemanticDuplicatePairs(entries, 0);
    const keys = pairs.map((p) => [p.a, p.b].sort().join(" "));
    expect(keys).toContain("agents/error-recovery evaluation/retry-resilience");
    expect(keys).toContain("frontend/dark-mode frontend/theme-tokens");
  });

  it("판정 완료 쌍은 탐색 안에서 마스킹 — 양쪽의 다음 이웃이 드러난다 (cycle 1704)", () => {
    const es = [
      e("a/retry-backoff", "재시도 백오프 지수 circuit", "## 재시도\n지수 백오프 circuit breaker 재시도 백오프"),
      e("b/retry-budget", "재시도 백오프 예산 circuit", "## 재시도\n지수 백오프 circuit breaker 예산"),
      e("c/backoff-policy", "백오프 정책 재시도 circuit", "## 백오프\n지수 백오프 circuit 정책"),
      e("d/etl", "배치 적재 파이프라인", "## 적재\nwarehouse partition"),
    ];
    const key = (p: { a: string; b: string }) => [p.a, p.b].sort().join(" ");
    const before = findSemanticDuplicatePairs(es, 0).map(key);
    expect(before[0]).toBe("a/retry-backoff b/retry-budget");
    const after = findSemanticDuplicatePairs(es, 0, [{ a: "b/retry-budget", b: "a/retry-backoff" }]).map(key);
    expect(after).not.toContain("a/retry-backoff b/retry-budget");
    expect(after.some((k) => k.includes("c/backoff-policy"))).toBe(true);
  });

  it("활성 목록에 없는 slug 의 판정 쌍은 무시", () => {
    const pairs = findSemanticDuplicatePairs(entries, 0, [{ a: "gone/x", b: "agents/error-recovery" }]);
    expect(pairs.map((p) => p.a + p.b).join()).toContain("error-recovery");
  });

  it("한쪽만 최근접인 entry 는 쌍을 만들지 않는다", () => {
    const pairs = findSemanticDuplicatePairs(entries, 0);
    expect(pairs.some((p) => p.a === "data/etl" || p.b === "data/etl")).toBe(false);
  });

  it("minScore 미만은 제외, 결과는 점수 내림차순", () => {
    const all = findSemanticDuplicatePairs(entries, 0);
    for (let i = 1; i < all.length; i++) expect(all[i - 1].score).toBeGreaterThanOrEqual(all[i].score);
    expect(findSemanticDuplicatePairs(entries, 1.01)).toEqual([]);
  });

  it("entry 2개 미만이면 빈 배열", () => {
    expect(findSemanticDuplicatePairs([entries[0]])).toEqual([]);
  });
});

// 실측 회귀: cycle 1662~1673 curate 가 손으로 통합한 8쌍 — 통합 전 상태 (원본 활성 + 통합 대상) 에서
// 상호 최근접으로 다시 잡혀야 한다. 원본은 archived 로 남아 있으므로 그것만 다시 활성 풀에 넣어 재현.
describe("실 위키 회귀 — 수동 통합 8쌍 재현", () => {
  const ROOT = path.join(process.cwd(), "content");
  const PAIRS: [string, string][] = [
    ["agents/multi-agent-collaboration-protocol-design-principles", "agents/multi-agent-collaboration-protocol-design"],
    ["agents/ai-agent-superpowers-guardrails-intent-alignment", "agents/ai-agent-control-accountability-guardrails"],
    ["evaluation/llm-agent-guardrails-access-control-hardening", "evaluation/ai-agent-external-interaction-malfunction-guardrails"],
    ["agents/ai-agent-guardrail-validation-pipeline-enhancement", "evaluation/llm-agent-autonomy-guardrail-enhancement"],
    ["prompt-engineering/llm-prompt-injection-defense-enhancement", "prompt-engineering/llm-prompt-injection-defense-rules-implementation"],
    ["agents/multimodal-agent-design-principles-implementation", "agents/designing-multimodal-agent-systems"],
    ["agents/autonomous-agent-error-recovery-resilient-design", "agents/ai-agent-robust-tool-error-recovery"],
    ["evaluation/llm-api-retry-logic-design-patterns-resilience", "harness-engineering/llm-api-reliability-policy-retry-logic-implementation"],
  ];
  const all = findMdxFiles(ROOT).map((f: string) => {
    const { data, content } = matter(fs.readFileSync(f, "utf-8"));
    return { slug: path.relative(ROOT, f).replace(/\.mdx$/, ""), frontmatter: data, body: content };
  });
  const bySlug = new Map(all.map((x: { slug: string }) => [x.slug, x]));
  const active = all.filter(
    (x: { slug: string; frontmatter: { status?: string } }) =>
      !x.slug.startsWith("journal/") && !x.slug.startsWith("reports/") && x.frontmatter.status !== "archived",
  );
  const present = PAIRS.filter(([a, b]) => bySlug.has(a) && bySlug.has(b));

  it.skipIf(present.length === 0)("원본을 되살린 풀에서 8쌍 전부 상호 최근접 ≥ 기본 임계값", () => {
    const pool = [...active, ...present.map(([a]) => bySlug.get(a))];
    const found = new Set(findSemanticDuplicatePairs(pool).map((p) => [p.a, p.b].sort().join(" ")));
    const missed = present.filter(([a, b]) => !found.has([a, b].sort().join(" ")));
    expect(missed).toEqual([]);
  });
});

describe("rankByMergeLikelihood", () => {
  const bySlug = new Map<string, { frontmatter: Record<string, unknown> }>([
    ["a/draft1", { frontmatter: { confidence: 1, source: "gap-pull" } }],
    ["a/draft2", { frontmatter: { confidence: 1, source: "gap-pull" } }],
    ["a/draft3", { frontmatter: { confidence: 1, source: "scout" } }],
    ["b/proven1", { frontmatter: { confidence: 3, source: "manual" } }],
    ["b/proven2", { frontmatter: { confidence: 4, source: "manual" } }],
    ["c/nometa", { frontmatter: {} }],
  ]);
  const pairs = [
    // 호출 계약: 점수 내림차순 입력 (findSemanticDuplicatePairs 출력)
    { a: "b/proven1", b: "b/proven2", score: 0.4 },
    { a: "a/draft3", b: "c/nometa", score: 0.39 },
    { a: "a/draft1", b: "b/proven1", score: 0.38 },
    { a: "a/draft2", b: "a/draft3", score: 0.35 },
    { a: "a/draft1", b: "a/draft2", score: 0.3 },
  ];

  it("둘 다 confidence 1 인 쌍을 앞에, 각 묶음 안은 점수순 유지", () => {
    const ranked = rankByMergeLikelihood(pairs, bySlug);
    expect(ranked.map((p: { score: number }) => p.score)).toEqual([0.35, 0.3, 0.4, 0.39, 0.38]);
  });

  it("confidence 없는 엔트리는 미검증 초안으로 치지 않는다 (뒤 묶음)", () => {
    const ranked = rankByMergeLikelihood([pairs[1], pairs[4]], bySlug);
    expect(ranked[0]).toBe(pairs[4]);
  });

  it("입력 배열을 바꾸지 않는다", () => {
    const before = pairs.map((p) => p.score);
    rankByMergeLikelihood(pairs, bySlug);
    expect(pairs.map((p) => p.score)).toEqual(before);
  });

  it("describePair 는 confidence 와 source 를 쌍 순서대로 붙인다", () => {
    expect(describePair(pairs[2], bySlug)).toBe("c1+c3 · gap-pull+manual");
    expect(describePair(pairs[1], bySlug)).toBe("c1+c? · scout+?");
  });
});
