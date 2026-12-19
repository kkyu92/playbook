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
  countSemanticBacklog,
  findNearestSemantic,
  rankByMergeLikelihood,
  groupPairsByTopic,
  findTopicClusters,
  takeWholeGroups,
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
describe("countSemanticBacklog", () => {
  // 세 엔트리가 한 주제에 몰림 — 대기열에는 상호 최근접 1쌍만 뜨지만 판정할 쌍은 3개
  const entries = [
    e("agents/retry-a", "재시도 백오프 복구", "## 백오프\n지수 백오프 circuit breaker"),
    e("agents/retry-b", "재시도 백오프 설계", "## 백오프\n지수 백오프 circuit breaker jitter"),
    e("agents/retry-c", "재시도 백오프 정책", "## 백오프\n지수 백오프 jitter"),
    e("frontend/dark-mode", "다크 모드 토큰 색상 대비", "## 색상\n테마 contrast palette"),
    e("data/etl", "배치 적재 파이프라인 스케줄", "## 적재\nwarehouse partition"),
  ];

  it("상호 최근접이 아닌 쌍까지 센다 — 대기열보다 크다", () => {
    expect(findSemanticDuplicatePairs(entries, 0.05)).toHaveLength(1);
    expect(countSemanticBacklog(entries, 0.05)).toEqual({ pairs: 3, entries: 3 });
  });

  it("'다른 주제' 판정 1건마다 쌍이 1개 줄어든다", () => {
    const reviewed = [{ a: "agents/retry-a", b: "agents/retry-b" }];
    expect(countSemanticBacklog(entries, 0.05, reviewed)).toEqual({ pairs: 2, entries: 3 });
  });

  it("통합으로 엔트리가 빠지면 그 엔트리가 물고 있던 쌍이 전부 빠진다", () => {
    const afterMerge = entries.filter((x) => x.slug !== "agents/retry-c");
    expect(countSemanticBacklog(afterMerge, 0.05)).toEqual({ pairs: 1, entries: 2 });
  });

  it("entry 2개 미만 · 닮은 쌍 없음이면 0", () => {
    expect(countSemanticBacklog([], 0.05)).toEqual({ pairs: 0, entries: 0 });
    expect(countSemanticBacklog(entries.slice(3), 0.05)).toEqual({ pairs: 0, entries: 0 });
  });
});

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
  // 통합 받은 글의 본문을 나중에 새로 쓰면 (cycle 1819) 원래 닮았던 근거가 사라진다.
  // 이 테스트가 보는 건 "통합을 결정한 시점의 두 글" 이므로, 새로 쓴 글은 통합 당시 원문을 고정 파일로 둔다
  // (파일명 = slug 의 / 를 __ 로). 본문을 새로 쓴 글이 PAIRS 에 있으면 git show HEAD:<path> 로 원문을 여기 남긴다
  const ORIGINALS = path.join(process.cwd(), "tests/fixtures/semantic-dup-originals");
  const all = findMdxFiles(ROOT).map((f: string) => {
    const slug = path.relative(ROOT, f).replace(/\.mdx$/, "");
    const frozen = path.join(ORIGINALS, slug.replace("/", "__") + ".mdx");
    const { data, content } = matter(fs.readFileSync(fs.existsSync(frozen) ? frozen : f, "utf-8"));
    return { slug, frontmatter: data, body: content };
  });
  const bySlug = new Map(all.map((x: (typeof all)[number]) => [x.slug, x]));
  const active = all.filter(
    (x: { slug: string; frontmatter: { status?: string } }) =>
      !x.slug.startsWith("journal/") && !x.slug.startsWith("reports/") && x.frontmatter.status !== "archived",
  );
  const present = PAIRS.filter(([a, b]) => bySlug.has(a) && bySlug.has(b));

  // 통합한 글은 지우지 않고 archived 로 남긴다. 파일이 없어졌다면 (삭제·이름 변경) 회귀 대상이 조용히 줄어든 것이므로
  // 건너뛰지 말고 실패시킨다 — 지운 글은 되살려 archived 로 두거나, 그 쌍을 PAIRS 에서 이유와 함께 뺀다 (cycle 1820)
  it("회귀 대상 8쌍의 글이 모두 있다", () => {
    expect(PAIRS.flat().filter((s) => !bySlug.has(s))).toEqual([]);
  });

  it("원본을 되살린 풀에서 8쌍 전부 상호 최근접 ≥ 기본 임계값", () => {
    // 통합 받은 쪽(b)도 나중에 다른 글로 연쇄 통합돼 archived 일 수 있다 (cycle 1808) — 둘 다 되살린다
    const activeSlugs = new Set(active.map((x: { slug: string }) => x.slug));
    const revived = [...new Set(present.flat())].filter((s) => !activeSlugs.has(s));
    const pool = [...active, ...revived.flatMap((s) => bySlug.get(s) ?? [])];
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

describe("groupPairsByTopic", () => {
  // 주제 2개: retry (r1~r4) 와 cache (c1,c2). 쌍은 엔트리가 겹치지 않는다 (상호 최근접 계약).
  const entries = [
    e("a/r1", "retry backoff jitter", "retry backoff jitter exponential"),
    e("a/r2", "retry backoff jitter", "retry backoff jitter exponential"),
    e("b/r3", "retry backoff", "retry backoff jitter deadline"),
    e("b/r4", "retry backoff", "retry backoff jitter deadline"),
    e("c/c1", "cache eviction ttl", "cache eviction ttl invalidation"),
    e("c/c2", "cache eviction ttl", "cache eviction ttl invalidation"),
    e("d/x1", "sqlite vacuum wal", "sqlite vacuum wal checkpoint"),
  ];
  const pRetry1 = { a: "a/r1", b: "a/r2", score: 0.9 };
  const pCache = { a: "c/c1", b: "c/c2", score: 0.8 };
  const pRetry2 = { a: "b/r3", b: "b/r4", score: 0.7 };

  it("쌍 사이 엔트리가 닮았으면 한 묶음 — 묶음 동료를 가장 앞선 쌍 뒤로 당긴다", () => {
    const groups = groupPairsByTopic([pRetry1, pCache, pRetry2], entries, 0.28);
    expect(groups).toEqual([[pRetry1, pRetry2], [pCache]]);
  });

  it("입력 순서가 묶음 사이 순서를 정한다", () => {
    const groups = groupPairsByTopic([pCache, pRetry2, pRetry1], entries, 0.28);
    expect(groups).toEqual([[pCache], [pRetry2, pRetry1]]);
  });

  it("'다른 주제' 로 판정한 엔트리 쌍을 거쳐서는 잇지 않는다", () => {
    const cross = ["a/r1", "a/r2"].flatMap((a) => ["b/r3", "b/r4"].map((b) => ({ a, b })));
    expect(groupPairsByTopic([pRetry1, pRetry2], entries, 0.28, cross)).toEqual([[pRetry1], [pRetry2]]);
    // 교차 4개 중 하나라도 남으면 이어진다
    expect(groupPairsByTopic([pRetry1, pRetry2], entries, 0.28, cross.slice(1))).toEqual([[pRetry1, pRetry2]]);
  });

  it("사슬로 이어진 쌍은 한 묶음 (A-B, B-C 면 A·B·C)", () => {
    const chain = [
      e("a/1", "alpha beta", "alpha beta alpha beta"),
      e("a/2", "alpha beta", "alpha beta alpha beta"),
      e("b/1", "beta gamma", "beta gamma beta gamma"),
      e("b/2", "beta gamma", "beta gamma beta gamma"),
      e("c/1", "gamma delta", "gamma delta gamma delta"),
      e("c/2", "gamma delta", "gamma delta gamma delta"),
      e("z/1", "omega", "omega psi"),
      e("z/2", "sigma", "sigma tau"),
    ];
    const pa = { a: "a/1", b: "a/2", score: 0.9 };
    const pb = { a: "b/1", b: "b/2", score: 0.8 };
    const pc = { a: "c/1", b: "c/2", score: 0.7 };
    // pa 와 pc 는 공유 토큰이 없지만 pb 를 거쳐 이어진다. 순서를 섞어도 루트는 가장 앞선 쌍.
    expect(groupPairsByTopic([pa, pc, pb], chain, 0.28)).toEqual([[pa, pc, pb]]);
  });

  it("쌍 0~1개 · 활성 목록에 없는 slug 는 그대로 통과", () => {
    expect(groupPairsByTopic([], entries)).toEqual([]);
    expect(groupPairsByTopic([pCache], entries)).toEqual([[pCache]]);
    const ghost = { a: "gone/1", b: "gone/2", score: 0.5 };
    expect(groupPairsByTopic([pCache, ghost], entries, 0.28)).toEqual([[pCache], [ghost]]);
  });
});

describe("takeWholeGroups", () => {
  const g = (n: number) => Array.from({ length: n }, (_, i) => ({ a: `a${i}`, b: `b${i}`, score: 0 }));
  it("쌍 수가 기준에 닿을 때까지 묶음을 통째로", () => {
    const groups = [g(1), g(3), g(2), g(1)];
    expect(takeWholeGroups(groups, 3).map((x) => x.length)).toEqual([1, 3]);
    expect(takeWholeGroups(groups, 4).map((x) => x.length)).toEqual([1, 3]);
    expect(takeWholeGroups(groups, 5).map((x) => x.length)).toEqual([1, 3, 2]);
  });
  it("기준이 전체보다 크면 전부, 0 이면 없음", () => {
    expect(takeWholeGroups([g(2), g(1)], 99)).toHaveLength(2);
    expect(takeWholeGroups([g(2)], 0)).toEqual([]);
  });
});

describe("findNearestSemantic", () => {
  const pool = [
    e("a/retry", "retry backoff jitter", "exponential backoff jitter retry budget"),
    e("a/cache", "cache layer eviction", "lru eviction cache warmup"),
    e("b/queue", "queue consumer lag", "consumer lag partition rebalance"),
  ];
  it("가장 닮은 기존 entry 와 점수를 돌려준다", () => {
    const hit = findNearestSemantic(e("", "retry backoff budget", "jitter retry exponential"), pool);
    expect(hit?.slug).toBe("a/retry");
    expect(hit!.score).toBeGreaterThan(0.5);
  });
  it("겹치는 말이 없으면 점수 0", () => {
    expect(findNearestSemantic(e("", "vector sharding", "shard replica"), pool)?.score).toBe(0);
  });
  it("비교 대상이 없으면 null", () => {
    expect(findNearestSemantic(e("", "retry"), [])).toBeNull();
  });
  it("후보를 넣어도 기존 목록은 그대로", () => {
    const before = pool.length;
    findNearestSemantic(e("", "retry"), pool);
    expect(pool).toHaveLength(before);
  });
});

describe("findTopicClusters", () => {
  // 공통 단어는 일부뿐이고 나머지는 글마다 다르다 — 쌍 점수는 낮지만 서로가 가장 가까운 이웃인 상태
  const uniq = (p: string, i: number) => Array.from({ length: 12 }, (_, k) => `${p}${"abcdefghijkl"[k]}${"mnopqrstuvwx"[i]}zz`).join(" ");
  const tool = (i: number, confidence = 1) => e(`agents/tool-${i}`, "x", `registry executor toolcall schema ${uniq("tool", i)}`, { confidence });
  const other = (i: number) => e(`infrastructure/other-${i}`, "x", uniq("other", i), { confidence: 1 });
  const others = Array.from({ length: 10 }, (_, i) => other(i));

  it("쌍 점수가 기준 아래여도 서로 이웃인 초안 5편을 한 묶음으로 찾는다", () => {
    const entries = [...Array.from({ length: 5 }, (_, i) => tool(i)), ...others];
    expect(findSemanticDuplicatePairs(entries)).toEqual([]);
    const clusters = findTopicClusters(entries);
    expect(clusters).toHaveLength(1);
    expect([...clusters[0].slugs].sort()).toEqual([0, 1, 2, 3, 4].map((i) => `agents/tool-${i}`));
  });

  it("4편이면 묶음이 아니고, 검증된 글 (confidence 2+) 은 세지 않는다", () => {
    const four = Array.from({ length: 4 }, (_, i) => tool(i));
    expect(findTopicClusters([...four, ...others])).toEqual([]);
    expect(findTopicClusters([...four, tool(4, 3), ...others])).toEqual([]);
  });

  it("'다른 주제' 로 판정한 쌍은 씨앗의 묶음에서 빠진다", () => {
    const entries = [...Array.from({ length: 5 }, (_, i) => tool(i)), ...others];
    const reviewed = [1, 2, 3, 4].map((i) => ({ a: "agents/tool-0", b: `agents/tool-${i}` }));
    expect(findTopicClusters(entries, reviewed)).toEqual([]);
  });
});
