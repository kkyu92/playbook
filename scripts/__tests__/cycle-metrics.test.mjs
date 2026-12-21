import { describe, it, expect } from "vitest";
import { chainDistribution, chainsZeroInLastN, shipCount, consecutiveFail, skillUpdateRequested } from "../lib/cycle-metrics.mjs";

const c = (n, chain, outcome, extra = {}) => ({ cycle_n: n, chain_selected: chain, execution: { outcome }, ...extra });

describe("cycle-metrics", () => {
  it("shipCount 는 PR 없이 main 직접 커밋한 success 사이클도 센다", () => {
    const cycles = [
      c(1, "curate", "success", { commit_hash: "abc" }),
      c(2, "review-code", "success", { pr_number: 12 }),
      c(3, "curate", "retro-only", { commit_hash: "def" }),
      c(4, "fix-incident", "fail", { commit_hash: "ghi" }),
      c(5, "curate", "success"),
      c(6, "curate", "partial", { commit_hash: "jkl" }),
    ];
    expect(shipCount(cycles, 10)).toBe(3);
    expect(shipCount(cycles, 2)).toBe(1);
  });

  it("consecutiveFail 은 같은 chain 5연속 fail 일 때만 met", () => {
    const fails = [1, 2, 3, 4, 5].map((n) => c(n, "curate", "fail"));
    expect(consecutiveFail(fails)).toEqual({ chain: "curate", met: true });
    const mixed = [...fails.slice(0, 4), c(5, "review-code", "fail")];
    expect(consecutiveFail(mixed).met).toBe(false);
    expect(consecutiveFail(fails.slice(0, 4)).met).toBe(false);
  });

  it("chainDistribution / chainsZeroInLastN 은 직전 N 만 본다", () => {
    const cycles = [c(1, "polish-ui", "success"), c(2, "curate", "retro-only"), c(3, "curate", "success")];
    const { dist, retroOnly, total } = chainDistribution(cycles, 2);
    expect(Object.fromEntries(dist)).toEqual({ curate: 2 });
    expect(retroOnly).toBe(1);
    expect(total).toBe(2);
    expect(chainsZeroInLastN(cycles, 2, ["curate", "polish-ui"])).toEqual(["polish-ui"]);
  });

  it("skillUpdateRequested 는 최신 meta-pattern 만 본다 — 이미 처리된 옛 요청은 무시", () => {
    const handled = ["memory: meta-pattern SE #512 SKILL 변경 내역", "memory: meta-pattern — SKILL 갱신 필요 (JIT search)"];
    expect(skillUpdateRequested(handled)).toBe(false);
    expect(skillUpdateRequested(["memory: meta-pattern — SKILL 갱신 필요", "옛 커밋"])).toBe(true);
    expect(skillUpdateRequested([])).toBe(false);
    expect(skillUpdateRequested([""])).toBe(false);
  });
});
