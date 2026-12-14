import { describe, it, expect } from "vitest";
import { categoryBreakdown, bulkView } from "../lib/lint-report.mjs";

const items = [
  { slug: "agents/a", days: 40 },
  { slug: "agents/b", days: 200 },
  { slug: "infrastructure/c", days: 90 },
  { slug: "agents/d", days: 200 },
  { slug: "lonely", days: 31 },
];

describe("categoryBreakdown", () => {
  it("첫 경로 조각별로 세고 많은 순으로 정렬한다", () => {
    expect(categoryBreakdown(items)).toEqual([["agents", 3], ["(root)", 1], ["infrastructure", 1]]);
  });

  it("빈 목록은 빈 배열", () => {
    expect(categoryBreakdown([])).toEqual([]);
  });
});

describe("bulkView", () => {
  it("top 을 넘으면 오래된 순 상위만 보여주고 나머지 건수를 알린다", () => {
    const v = bulkView(items, { top: 2 });
    expect(v.truncated).toBe(true);
    expect(v.shown.map((i) => i.slug)).toEqual(["agents/b", "agents/d"]);
    expect(v.hidden).toBe(3);
  });

  it("top 이하면 원래 순서 그대로 전부", () => {
    const v = bulkView(items, { top: 5 });
    expect(v).toEqual({ shown: items, hidden: 0, truncated: false });
  });

  it("full 이면 건수와 무관하게 원래 순서 그대로 전부", () => {
    const v = bulkView(items, { top: 1, full: true });
    expect(v.shown).toBe(items);
    expect(v.hidden).toBe(0);
    expect(v.truncated).toBe(false);
  });

  it("입력 배열을 바꾸지 않는다", () => {
    const before = items.map((i) => i.slug);
    bulkView(items, { top: 2 });
    expect(items.map((i) => i.slug)).toEqual(before);
  });
});
