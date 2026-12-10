import { describe, it, expect } from "vitest";
import { findStale, findUnused, findGraveCandidates, inboundCounts } from "../lib/wiki-grave.mjs";

const NOW = new Date("2026-12-10T00:00:00Z").getTime();
const OLD = "2026-09-01";
const NEW = "2026-12-01";
const e = (slug, fm = {}) => ({ slug, frontmatter: { date: OLD, confidence: 1, ...fm } });
const opts = { staleDays: 30, unusedDays: 30, now: NOW };

describe("wiki-grave", () => {
  it("Stale 은 archived / journal / reports / series 제외", () => {
    const entries = [
      e("agents/a"),
      e("agents/b", { status: "archived" }),
      e("journal/2026-09-01"),
      e("reports/weekly-1"),
      e("agents/c", { series: "playbook-journal" }),
    ];
    expect(findStale(entries, opts).map((s) => s.slug)).toEqual(["agents/a"]);
  });

  it("Stale 은 confidence 3+ 또는 최근 entry 제외", () => {
    const entries = [e("agents/a", { confidence: 3 }), e("agents/b", { date: NEW }), e("agents/c", { confidence: 2 })];
    expect(findStale(entries, opts).map((s) => s.slug)).toEqual(["agents/c"]);
  });

  it("Unused 는 archived 제외, hit 있으면 제외", () => {
    const entries = [e("agents/a"), e("agents/b", { status: "archived" }), e("agents/c")];
    expect(findUnused(entries, { "agents/c": 2 }, opts).map((u) => u.slug)).toEqual(["agents/a"]);
  });

  it("inbound 는 self-link 와 archived 발 링크를 세지 않음", () => {
    const entries = [
      e("agents/a", { connections: ["agents/a", "agents/b"] }),
      e("agents/x", { status: "archived", connections: ["agents/c"] }),
    ];
    expect(inboundCounts(entries)).toEqual({ "agents/b": 1 });
  });

  it("Grave = stale ∧ unused ∧ inbound 0, 오래된 순", () => {
    const entries = [
      e("agents/grave-old", { date: "2026-05-01" }),
      e("agents/grave", { connections: ["agents/linked"] }),
      e("agents/linked"), // inbound 1 → 제외
      e("agents/hit"), // hit 있음 → 제외
      e("agents/solid", { confidence: 4 }), // stale 아님 → 제외
      e("agents/only-archived-link"),
      e("agents/dead", { status: "archived", connections: ["agents/only-archived-link"] }),
    ];
    const grave = findGraveCandidates(entries, { "agents/hit": 1 }, opts).map((g) => g.slug);
    expect(grave).toEqual(["agents/grave-old", "agents/grave", "agents/only-archived-link"]);
  });

  it("hits 없으면 (통계 부족) 판정 불가 → 빈 배열", () => {
    expect(findGraveCandidates([e("agents/a")], null, opts)).toEqual([]);
  });
});
