import { describe, it, expect } from "vitest";
import { findStale, findUnused, findGraveCandidates, inboundCounts, resolveMovedHits, findTruncatedRemnants } from "../lib/wiki-grave.mjs";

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

  it("Stale 기준일은 last_verified, 없으면 date (cycle 1937)", () => {
    const entries = [e("agents/a", { last_verified: NEW }), e("agents/b"), e("agents/c", { date: NEW, last_verified: OLD })];
    expect(findStale(entries, opts).map((s) => s.slug)).toEqual(["agents/b", "agents/c"]);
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

describe("resolveMovedHits (cycle 1865)", () => {
  it("카테고리 이동으로 옛 경로에 남은 hit 를 지금 경로로 합산", () => {
    const hits = { "harness-engineering/a": 2, "infrastructure/a": 1, "solutions/x/y": 3 };
    expect(resolveMovedHits(hits, ["infrastructure/a", "agents/b"])).toEqual({ "infrastructure/a": 3, "solutions/x/y": 3 });
  });

  it("같은 파일 이름이 둘 이상이면 옮기지 않고, 지금 경로와 정확히 같은 키는 그대로", () => {
    const hits = { "old/dup": 1, "agents/dup": 4 };
    expect(resolveMovedHits(hits, ["agents/dup", "infrastructure/dup"])).toEqual({ "old/dup": 1, "agents/dup": 4 });
  });

  it("이동된 글은 Unused·Grave 에서 빠진다", () => {
    const entries = [e("infrastructure/moved"), e("agents/never")];
    const hits = { "harness-engineering/moved": 1 };
    expect(findUnused(entries, hits, opts).map((u) => u.slug)).toEqual(["agents/never"]);
    expect(findGraveCandidates(entries, hits, opts).map((g) => g.slug)).toEqual(["agents/never"]);
  });

  describe("findTruncatedRemnants (cycle 1879)", () => {
    const full = "도입\n\n## 개념\n본문\n\n## 트레이드오프\n- a\n\n## 실전 체크리스트\n- [ ] b\n";
    const cut = "도입 문단.\n\n## 모델 안전 게이트\n게이트 정의 한 문단으로 끝남.\n";
    const g = (slug, body, fm = {}) => ({ ...e(slug, { source: "scout", ...fm }), body });

    it("생성 글에서 두 소절이 모두 없으면 잔여, 짧은 순", () => {
      const entries = [g("agents/long", cut + "x".repeat(500)), g("agents/short", cut), g("agents/ok", full)];
      expect(findTruncatedRemnants(entries).map((r) => r.slug)).toEqual(["agents/short", "agents/long"]);
    });

    it("소절 하나라도 있으면 (### 포함) 잔여 아님", () => {
      const entries = [g("agents/a", cut + "\n### 트레이드오프\n- a\n"), g("agents/b", cut + "\n## 실전 체크리스트\n- [ ] x\n")];
      expect(findTruncatedRemnants(entries)).toEqual([]);
    });

    it("손으로 쓴 글 · 손본 글(confidence 2+) · archived · 시리즈 제외", () => {
      const entries = [
        g("agents/manual", cut, { source: "manual" }),
        g("agents/curated", cut, { confidence: 2 }),
        g("agents/old", cut, { status: "archived" }),
        g("reports/week-1", cut, { source: "gap-pull" }),
      ];
      expect(findTruncatedRemnants(entries)).toEqual([]);
    });

    it("본문에서 '트레이드오프' 가 헤딩이 아닌 문장 속에만 있으면 잔여", () => {
      expect(findTruncatedRemnants([g("agents/a", cut + "트레이드오프는 다음 글에서.\n")]).map((r) => r.slug)).toEqual(["agents/a"]);
    });
  });
});
