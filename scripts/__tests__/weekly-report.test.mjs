import { describe, it, expect } from "vitest";
import { isWeeklyReport, pathToSlug, selectWeekEntries } from "../lib/weekly-report.mjs";

const entry = (slug, date, tags = []) => ({ slug, frontmatter: { date, tags } });

describe("weekly-report 집계", () => {
  it("직전 주간 리포트는 세지 않는다 — 0편인 주에 경고가 가려지지 않게", () => {
    const entries = [entry("reports/week-2026-49", "2026-11-29", ["weekly-report"])];
    const got = selectWeekEntries(entries, { startStr: "2026-11-29", endStr: "2026-12-06" });
    expect(got).toEqual([]);
  });

  it("reports/ 아래 일반 글은 센다", () => {
    const e = entry("reports/llm-infra-cost-token-anomaly-detection-report", "2026-12-08");
    expect(isWeeklyReport(e)).toBe(false);
    const got = selectWeekEntries([e], { startStr: "2026-12-07", endStr: "2026-12-13" });
    expect(got).toHaveLength(1);
  });

  it("날짜가 지난 주라도 이번 주에 main 에 들어온 글은 late 로 센다", () => {
    const entries = [
      entry("agents/a", "2026-11-20"),
      entry("agents/b", "2026-12-08"),
      entry("agents/c", "2026-11-20"),
    ];
    const got = selectWeekEntries(entries, {
      startStr: "2026-12-07",
      endStr: "2026-12-13",
      landedSlugs: new Set(["agents/a", "agents/b"]),
    });
    expect(got.map((s) => [s.entry.slug, s.late])).toEqual([
      ["agents/a", true],
      ["agents/b", false],
    ]);
  });

  it("git 경로를 manifest slug 로 바꾼다", () => {
    expect(pathToSlug("content/agents/x.mdx")).toBe("agents/x");
    expect(pathToSlug("content/reports/week-2026-51.mdx")).toBe("reports/week-2026-51");
    expect(pathToSlug("content/INDEX.md")).toBe("INDEX");
    expect(pathToSlug("docs/x.mdx")).toBeNull();
  });
});
