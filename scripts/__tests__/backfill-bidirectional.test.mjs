import { describe, it, expect } from "vitest";
import { planBackfill } from "../lib/backfill-plan.mjs";
import { MAX_CONNECTIONS } from "../lib/bidirectional-sync.mjs";

const e = (slug, connections = [], fm = {}) => ({ slug, frontmatter: { connections, ...fm } });
const conns = (working, slug) => working.find((w) => w.slug === slug).newConnections;

describe("planBackfill (cycle 1846)", () => {
  it("활성 entry 사이의 단방향 연결은 역방향을 채운다", () => {
    const { working, addedCount } = planBackfill([e("a/x", ["a/y"]), e("a/y")]);
    expect(conns(working, "a/y")).toEqual(["a/x"]);
    expect(addedCount).toBe(1);
  });

  it("보관 entry 의 연결을 뒤집어 활성 → 보관 연결을 만들지 않는다", () => {
    const { working, addedCount } = planBackfill([e("a/dead", ["a/live"], { status: "archived" }), e("a/live")]);
    expect(conns(working, "a/live")).toEqual([]);
    expect(addedCount).toBe(0);
  });

  it("활성 → 보관 연결이 있어도 보관 entry 에 역방향을 쓰지 않는다", () => {
    const { working } = planBackfill([e("a/live", ["a/dead"]), e("a/dead", [], { status: "archived" })]);
    expect(conns(working, "a/dead")).toEqual([]);
  });

  it("상대 entry 가 가득 차 있으면 기존 연결을 밀어내지 않고 역방향을 건너뛴다", () => {
    const full = Array.from({ length: MAX_CONNECTIONS }, (_, i) => `a/n${i}`);
    const entries = [e("a/hub", full), e("a/x", ["a/hub"]), ...full.map((s) => e(s, ["a/hub"]))];
    const { working, evictions } = planBackfill(entries);
    expect(conns(working, "a/hub")).toEqual(full);
    expect(evictions).toEqual([]);
  });

  it("원래부터 cap 을 넘던 entry 는 깎지 않고 반대편 연결도 지우지 않는다 (cycle 1921)", () => {
    const over = Array.from({ length: MAX_CONNECTIONS + 2 }, (_, i) => `a/n${i}`);
    const entries = [e("a/hub", over), ...over.map((s) => e(s, ["a/hub"]))];
    const { working, evictions } = planBackfill(entries);
    expect(conns(working, "a/hub")).toEqual(over);
    expect(evictions).toEqual([]);
    for (const s of over) expect(conns(working, s)).toEqual(["a/hub"]);
  });

  it("원래부터 cap 을 넘던 entry 에는 역방향을 더 넣지 않는다", () => {
    const over = Array.from({ length: MAX_CONNECTIONS + 1 }, (_, i) => `a/n${i}`);
    const entries = [e("a/hub", over), e("a/x", ["a/hub"]), ...over.map((s) => e(s))];
    const { working } = planBackfill(entries);
    expect(conns(working, "a/hub")).toEqual(over);
  });
});
