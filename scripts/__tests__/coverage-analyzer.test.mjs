import { describe, it, expect } from "vitest";
import {
  analyzeCoverage,
  computeTarget,
  computeGapScore,
  computeDemand,
  TARGET_FLOOR,
  DEMAND_FLOOR,
  COVERAGE_CATEGORIES,
} from "../coverage-analyzer.mjs";

const TODAY = new Date().toISOString().slice(0, 10);

function makeEntry(category, confidence = 3, date = TODAY, source = "manual", last_verified = null) {
  return {
    slug: `${category}/test-${Math.random().toString(36).slice(2, 8)}`,
    frontmatter: {
      title: "Test",
      category,
      confidence,
      date,
      source,
      last_verified: last_verified || undefined,
    },
  };
}

describe("computeTarget", () => {
  it("empty counts → TARGET_FLOOR", () => {
    expect(computeTarget([])).toBe(TARGET_FLOOR);
  });

  it("median < floor → floor", () => {
    expect(computeTarget([1, 2, 3])).toBe(TARGET_FLOOR);
  });

  it("median > floor → median (floored)", () => {
    expect(computeTarget([10, 12, 14, 16, 18])).toBe(14);
  });

  it("even length median 처리", () => {
    // [2,4,6,8] → median = 5 → floor(5) = 5 < 8 → floor
    expect(computeTarget([2, 4, 6, 8])).toBe(TARGET_FLOOR);
    // [10,12,14,16] → median = 13 → 13 > 8 → 13
    expect(computeTarget([10, 12, 14, 16])).toBe(13);
  });
});

describe("computeGapScore", () => {
  it("target 도달 → 0", () => {
    expect(computeGapScore({ count: 8, target: 8 })).toBe(0);
  });

  it("count 0 → size part = target * 3", () => {
    expect(computeGapScore({ count: 0, target: 8 })).toBe(24);
  });

  it("수요 계수 곱", () => {
    expect(computeGapScore({ count: 0, target: 8, demand: 0.5 })).toBe(12);
  });

  it("over target → 0 (큰 카테고리가 점수를 얻지 않음 — 양의 피드백 폭주 회귀 방지)", () => {
    expect(computeGapScore({ count: 400, target: 50, demand: 1 })).toBe(0);
  });
});

describe("computeDemand", () => {
  it("소비 데이터 없음 → 1", () => {
    expect(computeDemand(null, 0.6)).toBe(1);
    expect(computeDemand(0.2, 0)).toBe(1);
  });

  it("최고 카테고리 → 1, 한 번도 안 쓰인 카테고리 → floor", () => {
    expect(computeDemand(0.6, 0.6)).toBe(1);
    expect(computeDemand(0, 0.6)).toBe(DEMAND_FLOOR);
  });
});

describe("analyzeCoverage — empty manifest", () => {
  it("entries 0 → totalEntries 0, target floor, balance 0", () => {
    const result = analyzeCoverage({ entries: [] });
    expect(result.totalEntries).toBe(0);
    expect(result.target).toBe(TARGET_FLOOR);
    expect(result.balance).toBe(0);
    expect(result.categories.every((c) => c.count === 0)).toBe(true);
  });
});

describe("analyzeCoverage — gap ranking", () => {
  it("empty 카테고리 gapScore 가장 높음", () => {
    const entries = [
      ...Array(10).fill(0).map(() => makeEntry("harness-engineering")),
      makeEntry("prompt-engineering"),
    ];
    const result = analyzeCoverage({ entries });
    expect(result.gaps[0].name).not.toBe("harness-engineering"); // over → gap=0
    // Top gap 은 empty 카테고리 중 하나 (알파벳 tiebreak)
    const topName = result.gaps[0].name;
    const topCat = result.categories.find((c) => c.name === topName);
    expect(topCat.count).toBe(0);
  });

  it("tiebreak — 알파벳 ASC", () => {
    // 모두 count 0 (empty) → 동점. 알파벳 ASC.
    const result = analyzeCoverage({ entries: [] });
    const emptyGaps = result.categories.filter((c) => c.gapScore > 0).sort((a, b) => {
      if (b.gapScore !== a.gapScore) return b.gapScore - a.gapScore;
      return a.name.localeCompare(b.name);
    });
    expect(emptyGaps[0].name).toBe("agents"); // ASC 첫
  });
});

describe("analyzeCoverage — sourceMix", () => {
  it("source 없으면 manual default", () => {
    const entries = [
      makeEntry("prompt-engineering", 3, "2026-04-01", undefined),
      makeEntry("prompt-engineering", 3, "2026-04-01", "scout"),
    ];
    entries[0].frontmatter.source = undefined;
    const result = analyzeCoverage({ entries });
    expect(result.sourceMix.manual).toBe(1);
    expect(result.sourceMix.scout).toBe(1);
  });
});

describe("analyzeCoverage — balance", () => {
  it("한 카테고리 집중 → balance 낮음", () => {
    const entries = Array(10).fill(0).map(() => makeEntry("harness-engineering"));
    const result = analyzeCoverage({ entries });
    expect(result.balance).toBeLessThan(0.3);
    expect(result.balanceLabel).toContain("편향");
  });

  it("균등 분배 → balance 높음 또는 '균형 유지'", () => {
    const entries = [
      makeEntry("harness-engineering"),
      makeEntry("prompt-engineering"),
    ];
    const result = analyzeCoverage({ entries });
    expect(["성장 중", "균형 유지"]).toContain(result.balanceLabel);
  });
});

describe("analyzeCoverage — category status", () => {
  it("status: empty/low/ok/over 분류", () => {
    // target 계산: counts=[0,10,10,10,...], median 의 floor
    // 10 카테고리 중 harness 10개, 나머지 0 → counts=[0,0,0,0,0,0,0,0,0,10] (sorted)
    // median = 0 → max(8, 0) = 8
    const entries = Array(10).fill(0).map(() => makeEntry("harness-engineering"));
    const result = analyzeCoverage({ entries });
    const harness = result.categories.find((c) => c.name === "harness-engineering");
    const agents = result.categories.find((c) => c.name === "agents");
    expect(harness.status).toBe("over"); // 10 > 8
    expect(agents.status).toBe("empty"); // 0
  });
});

describe("analyzeCoverage — 소비 피드백 (cycle 1697)", () => {
  it("archived 엔트리는 커버리지에서 제외", () => {
    const archived = makeEntry("android-ai");
    archived.frontmatter.status = "archived";
    const result = analyzeCoverage({ entries: [archived, makeEntry("android-ai")] });
    expect(result.categories.find((c) => c.name === "android-ai").count).toBe(1);
    expect(result.totalEntries).toBe(1);
  });

  it("confidence 1 엔트리가 많아도 over-target 카테고리는 gap 이 아님", () => {
    const entries = [
      ...Array(40).fill(0).map(() => makeEntry("agents", 1)),
      ...Array(8).fill(0).map(() => makeEntry("reports", 3)),
    ];
    const result = analyzeCoverage({ entries });
    expect(result.gaps.map((g) => g.name)).not.toContain("agents");
  });

  it("같은 크기 결손이면 검색에 쓰이는 카테고리가 먼저", () => {
    const used = makeEntry("infrastructure");
    const unused = makeEntry("android-ai");
    const filler = Array(20).fill(0).map(() => makeEntry("agents"));
    // data-engineering 은 비워 둔다
    const result = analyzeCoverage(
      { entries: [used, unused, ...filler] },
      { hitSlugs: [used.slug] },
    );
    const infra = result.categories.find((c) => c.name === "infrastructure");
    const android = result.categories.find((c) => c.name === "android-ai");
    expect(infra.demand).toBe(1);
    expect(android.demand).toBe(DEMAND_FLOOR);
    expect(infra.gapScore).toBeGreaterThan(android.gapScore);
    // 빈 카테고리는 수요 판단 불가 → 1 (새 카테고리 성장 동결 방지)
    expect(result.categories.find((c) => c.name === "data-engineering").demand).toBe(1);
  });
});

describe("analyzeCoverage — 카테고리 이동 뒤 옛 경로 hit (cycle 1865)", () => {
  it("옛 경로로 남은 hit 도 지금 카테고리의 소비로 센다", () => {
    const moved = makeEntry("infrastructure");
    const unused = makeEntry("android-ai");
    const filler = Array(20).fill(0).map(() => makeEntry("agents"));
    const oldKey = "harness-engineering/" + moved.slug.split("/").pop();
    const result = analyzeCoverage({ entries: [moved, unused, ...filler] }, { hitSlugs: [oldKey] });
    expect(result.categories.find((c) => c.name === "infrastructure").demand).toBe(1);
  });
});

describe("analyzeCoverage — reports 는 커버리지 대상 아님 (cycle 1841)", () => {
  it("reports 가 비어 있어도 갭이 아니고, 카테고리 목록에도 없다", () => {
    const entries = COVERAGE_CATEGORIES.flatMap((c) => Array(10).fill(0).map(() => makeEntry(c)));
    const result = analyzeCoverage({ entries });
    expect(result.categories.map((c) => c.name)).not.toContain("reports");
    expect(result.gaps).toEqual([]);
  });

  it("주간 리포트가 많아도 target 을 끌어내리지 않는다", () => {
    // 커버리지 카테고리 절반은 10편, 절반은 30편 → median 20
    const base = COVERAGE_CATEGORIES.flatMap((c, i) =>
      Array(i % 2 ? 30 : 10).fill(0).map(() => makeEntry(c)),
    );
    const withReports = [...base, ...Array(40).fill(0).map(() => makeEntry("reports"))];
    expect(analyzeCoverage({ entries: base }).target).toBe(20);
    expect(analyzeCoverage({ entries: withReports }).target).toBe(20);
    // 전체 글 수는 그대로 센다 (대시보드 total entries)
    expect(analyzeCoverage({ entries: withReports }).totalEntries).toBe(base.length + 40);
  });
});

describe("analyzeCoverage staleEntries — series 제외 (cycle 1835)", () => {
  const OLD = "2025-01-01";
  const entry = (slug, extra = {}) => ({
    slug,
    frontmatter: { title: slug, category: slug.split("/")[0], confidence: 2, date: OLD, ...extra },
  });

  it("journal / reports / series 는 오래돼도 stale 아님, 일반 entry 는 stale", () => {
    const r = analyzeCoverage({
      entries: [
        entry("journal/playbook-journal-000-bootstrap", { series: "playbook-journal" }),
        entry("reports/weekly-2025-01"),
        entry("agents/series-part", { series: "some-series" }),
        entry("agents/old-entry"),
      ],
    });
    expect(r.staleEntries.map((e) => e.slug)).toEqual(["agents/old-entry"]);
  });

  it("archived 는 stale 아님", () => {
    const r = analyzeCoverage({ entries: [entry("agents/gone", { status: "archived" })] });
    expect(r.staleEntries).toEqual([]);
  });
});
