import { describe, it, expect } from "vitest";
import {
  absorbedBy,
  activeSlugs,
  findArchivedLinks,
  findBrokenMergeChains,
  findSelfLinks,
  getMergedInto,
  planArchivedLinkRewire,
  replaceConnectionsLine,
  resolveMergeTarget,
} from "../lib/archived-links.mjs";

const merged = (to) => ({ status: "archived", description: `요약 (중복 — ${to} 로 통합, cycle 1638 curate)` });
const e = (slug, fm = {}) => ({ slug, frontmatter: { connections: [], ...fm } });

describe("archived-links", () => {
  it("getMergedInto 는 통합 표기에서 slug 를 뽑고, 없으면 null", () => {
    expect(getMergedInto("x (중복 — agents/foo-bar 로 통합, cycle 1)")).toBe("agents/foo-bar");
    expect(getMergedInto("생성 변주 퇴역")).toBeNull();
    expect(getMergedInto(undefined)).toBeNull();
  });

  it("getMergedInto 는 받침 뒤 '으로 통합' 과 slug 뒤 덧붙임도 읽는다 (cycle 1985)", () => {
    expect(getMergedInto("x (중복 — harness-engineering/ai-agent-external-version-confidence-calibration 으로 통합, cycle 1691 curate)")).toBe(
      "harness-engineering/ai-agent-external-version-confidence-calibration",
    );
    expect(getMergedInto("x (중복 — context-engineering/wiki-category-migration-execution-runbook Phase 4 로 통합, cycle 1689 curate)")).toBe(
      "context-engineering/wiki-category-migration-execution-runbook",
    );
    expect(getMergedInto("x (중복 — agents/foo-bar로 통합)")).toBe("agents/foo-bar");
    // 통합 표기가 괄호 밖으로 이어지지 않는다 — 다른 괄호의 '로 통합' 을 끌어오지 않음
    expect(getMergedInto("x (중복 — agents/foo-bar 검토) 나중에 (b 로 통합)")).toBeNull();
    expect(getMergedInto("x (중복 — agents/foo-bar 는 별개, 통합 안 함)")).toBeNull();
  });

  it("resolveMergeTarget 은 연쇄 통합을 끝까지 따라가고 순환이면 null", () => {
    const entries = [
      e("a/x", merged("a/y")),
      e("a/y", merged("a/z")),
      e("a/z"),
      e("a/p", merged("a/q")),
      e("a/q", merged("a/p")),
    ];
    const bySlug = new Map(entries.map((x) => [x.slug, x]));
    expect(resolveMergeTarget("a/x", bySlug)).toBe("a/z");
    expect(resolveMergeTarget("a/p", bySlug)).toBeNull();
  });

  it("absorbedBy 는 통합을 받은 entry 별로 직접 가리키는 archived 를 모은다", () => {
    const entries = [e("a/x", merged("a/z")), e("a/y", merged("a/z")), e("a/z"), e("a/w", { status: "archived" })];
    const m = absorbedBy(entries);
    expect(m.get("a/z")).toEqual(["a/x", "a/y"]);
    expect(m.size).toBe(1);
  });

  it("findBrokenMergeChains: 대상이 표기 없이 보관됨 · 대상 없음 · 순환만 잡고 정상 연쇄는 통과", () => {
    const entries = [
      e("a/ok", merged("a/mid")),
      e("a/mid", merged("a/live")),
      e("a/live"),
      e("a/b1", merged("a/dead")),
      e("a/dead", { status: "archived", description: "퇴역" }),
      e("a/b2", merged("a/none")),
      e("a/p", merged("a/q")),
      e("a/q", merged("a/p")),
    ];
    const r = findBrokenMergeChains(entries);
    expect(r.map((x) => x.slug)).toEqual(["a/b1", "a/b2", "a/p", "a/q"]);
    expect(r[0].reason).toContain("a/dead 가 통합 표기 없이 보관됨");
    expect(r[1].reason).toContain("a/none 없음");
    expect(r[2].reason).toContain("순환");
  });

  it("activeSlugs 는 archived 를 연결 후보에서 뺀다", () => {
    const entries = [e("a/live"), e("a/dead", { status: "archived" })];
    expect(activeSlugs(entries)).toEqual(["a/live"]);
  });

  it("findArchivedLinks 는 활성 → archived 연결만 (archived 가 거는 링크는 제외)", () => {
    const entries = [
      e("a/live", { connections: ["a/dead", "a/other"] }),
      e("a/other"),
      e("a/dead", { status: "archived", connections: ["a/other", "a/dead2"] }),
      e("a/dead2", { status: "archived" }),
    ];
    expect(findArchivedLinks(entries)).toEqual([{ from: "a/live", to: "a/dead" }]);
  });

  it("planArchivedLinkRewire: 통합 대상 교체(순서 유지) · 표기 없으면 제거 · 중복/자기참조 제거", () => {
    const entries = [
      e("a/live", { connections: ["a/m1", "a/keep", "a/retired", "a/target", "a/m2"] }),
      e("a/self", { connections: ["a/m-self", "a/keep"] }),
      e("a/keep"),
      e("a/target"),
      e("a/m1", merged("a/target")),
      e("a/m2", merged("a/target")),
      e("a/m-self", merged("a/self")),
      e("a/retired", { status: "archived", description: "생성 변주 퇴역" }),
    ];
    const plans = planArchivedLinkRewire(entries);
    const live = plans.find((p) => p.slug === "a/live");
    expect(live.after).toEqual(["a/target", "a/keep"]);
    expect(live.dropped).toEqual(["a/retired"]);
    expect(live.replaced.map((r) => r.from)).toEqual(["a/m1", "a/m2"]);
    const self = plans.find((p) => p.slug === "a/self");
    expect(self.after).toEqual(["a/keep"]);
    expect(self.dropped).toEqual(["a/m-self"]);
    expect(plans.find((p) => p.slug === "a/keep")).toBeUndefined();
  });

  it("replaceConnectionsLine 은 한 줄 배열만 교체하고 다른 서식은 보존", () => {
    const raw = `---\ntitle: "T"\ndate: "2026-01-01"\nconnections: [a/x, a/y]\nstatus: draft\n---\n\n본문 connections: [a/x]\n`;
    const out = replaceConnectionsLine(raw, ["a/y"]);
    expect(out).toBe(`---\ntitle: "T"\ndate: "2026-01-01"\nconnections: [a/y]\nstatus: draft\n---\n\n본문 connections: [a/x]\n`);
  });

  it("replaceConnectionsLine 은 블록 목록도 같은 들여쓰기로 교체", () => {
    const block = `---\ntitle: T\nconnections:\n  - a/x\n  - a/z\nstatus: complete\n---\n\n본문\n  - a/x\n`;
    expect(replaceConnectionsLine(block, ["a/y", "a/z"])).toBe(
      `---\ntitle: T\nconnections:\n  - a/y\n  - a/z\nstatus: complete\n---\n\n본문\n  - a/x\n`,
    );
    // 접힌 스칼라(여러 줄 항목) + 들여쓰기 없는 목록 + frontmatter 마지막 키
    const folded = `---\ntitle: T\nconnections:\n  - >-\n    a/very-long\n  - a/x\nstatus: draft\n---\n`;
    expect(replaceConnectionsLine(folded, ["a/y"])).toBe(`---\ntitle: T\nconnections:\n  - a/y\nstatus: draft\n---\n`);
    const flush = `---\ntitle: T\nconnections:\n- a/x\n---\n`;
    expect(replaceConnectionsLine(flush, ["a/y", "a/q"])).toBe(`---\ntitle: T\nconnections:\n- a/y\n- a/q\n---\n`);
  });

  it("replaceConnectionsLine 은 판단할 수 없는 서식이면 null", () => {
    expect(replaceConnectionsLine(`---\ntitle: T\n---\n`, ["a/y"])).toBeNull();
    expect(replaceConnectionsLine(`---\ntitle: T\nconnections:\nstatus: draft\n---\n`, ["a/y"])).toBeNull();
    expect(replaceConnectionsLine(`---\nconnections: [a/x]\nconnections: [a/z]\n---\n`, ["a/y"])).toBeNull();
    expect(replaceConnectionsLine(`본문만\n`, ["a/y"])).toBeNull();
  });

  it("findSelfLinks 는 connections 에 자기 slug 가 든 엔트리를 찾는다 (cycle 1822)", () => {
    const e = (slug, connections, status) => ({ slug, frontmatter: { connections, ...(status ? { status } : {}) } });
    const entries = [
      e("a/self-only", ["a/self-only"]),
      e("a/mixed", ["a/other", "a/mixed"]),
      e("a/other", ["a/mixed"]),
      e("a/none", []),
      e("a/old", ["a/old"], "archived"),
    ];
    expect(findSelfLinks(entries)).toEqual([{ slug: "a/self-only", only: true }, { slug: "a/mixed", only: false }]);
  });
});
