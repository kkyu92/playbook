import { describe, it, expect } from "vitest";
import { isWeeklyReport, pathToSlug, recommendCategories, selectWeekEntries } from "../lib/weekly-report.mjs";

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

const kentry = (slug, category, status = "draft", date = "2026-12-15") => ({
  slug,
  frontmatter: { category, status, date, tags: [] },
});

describe("weekly-report 보관 글·추천 (cycle 1844)", () => {
  it("보관된 글은 이번 주 학습으로 세지 않는다", () => {
    const entries = [kentry("agents/a", "agents"), kentry("agents/b", "agents", "archived")];
    const got = selectWeekEntries(entries, { startStr: "2026-12-14", endStr: "2026-12-20" });
    expect(got.map((s) => s.entry.slug)).toEqual(["agents/a"]);
  });

  it("보관된 글은 늦게 들어왔어도 세지 않는다", () => {
    const e = kentry("agents/b", "agents", "archived", "2026-11-01");
    const got = selectWeekEntries([e], { startStr: "2026-12-14", endStr: "2026-12-20", landedSlugs: new Set(["agents/b"]) });
    expect(got).toEqual([]);
  });

  it("reports 는 추천하지 않는다", () => {
    const entries = [kentry("reports/x", "reports", "complete")];
    const got = recommendCategories(entries, [], 20).map((w) => w.category);
    expect(got).not.toContain("reports");
  });

  it("활성 글이 적은 카테고리부터, 보관 글은 활성 수에서 뺀다", () => {
    const entries = [
      kentry("agents/1", "agents"),
      kentry("agents/2", "agents"),
      kentry("evaluation/1", "evaluation"),
      kentry("evaluation/2", "evaluation", "archived"),
      kentry("evaluation/3", "evaluation", "archived"),
    ];
    const week = [kentry("prompt-engineering/1", "prompt-engineering")];
    const got = recommendCategories(entries, week.map((e) => e), 20);
    expect(got.find((w) => w.category === "prompt-engineering")).toBeUndefined();
    const ev = got.findIndex((w) => w.category === "evaluation");
    const ag = got.findIndex((w) => w.category === "agents");
    expect(got[ev].active).toBe(1);
    expect(ev).toBeLessThan(ag);
    expect(got[0].active).toBe(0); // 글 0편인 카테고리가 맨 앞
  });
});
