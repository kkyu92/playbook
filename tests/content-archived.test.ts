import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import fs from "fs";
import { getManifest, getFullManifest, getAllSlugs, getMergedInto, getEntry, resolveMergeTarget } from "@/lib/content";

// archived = 중복/통합 산물. 공개 화면(목록·사이드바·사이트맵·RSS·검색)에서는 빠지고,
// 페이지 자체는 옛 링크용으로 계속 생성되어야 한다. (cycle 1642 — 78건이 목록에 그대로 노출되던 문제)
describe("archived 엔트리 공개 노출 정책", () => {
  execSync("node scripts/generate-content-manifest.mjs", { stdio: "pipe" });
  const full = getFullManifest();
  const archivedSlugs = full.entries.filter((e) => e.frontmatter.status === "archived").map((e) => e.slug);

  it("공개 manifest 에는 archived 가 없다", () => {
    expect(getManifest().entries.some((e) => e.frontmatter.status === "archived")).toBe(false);
    expect(getManifest().entries.length).toBe(full.entries.length - archivedSlugs.length);
  });

  // cycle 1838 — 그래프 필터가 생성기의 NODE_ENV=production 분기에만 있어 로컬·환경변수 없는 빌드에서 홈 그래프에 archived 349편·간선 2220개가 그대로 그려짐
  it("공개 manifest 그래프에도 archived 노드·간선이 없다", () => {
    const archived = new Set(archivedSlugs);
    expect(archived.size).toBeGreaterThan(0);
    const { nodes, edges } = getManifest().graph;
    expect(nodes.filter((n) => archived.has(n.id)).map((n) => n.id)).toEqual([]);
    expect(edges.filter((e) => archived.has(e.source) || archived.has(e.target))).toEqual([]);
  });

  // cycle 1839 — 생성기가 NODE_ENV=production 일 때만 draft 를 그래프에서 빼서, 그 값으로 빌드하면
  // 목록·검색에 보이는 초안 519편이 그래프에서만 사라짐 (공개 809편 중 290편만 그려짐). 환경과 무관해야 한다.
  it("NODE_ENV=production 으로 생성해도 그래프 노드가 공개 글 전부를 담는다 (초안 포함)", () => {
    execSync("node scripts/generate-content-manifest.mjs", { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
    try {
      const raw = JSON.parse(fs.readFileSync("src/generated/content-manifest.json", "utf-8"));
      const archived = new Set(raw.entries.filter((e: { frontmatter: { status: string } }) => e.frontmatter.status === "archived").map((e: { slug: string }) => e.slug));
      const nodeIds = new Set(raw.graph.nodes.map((n: { id: string }) => n.id));
      const publicSlugs = raw.entries.map((e: { slug: string }) => e.slug).filter((s: string) => !archived.has(s));
      expect(publicSlugs.filter((s: string) => !nodeIds.has(s))).toEqual([]);
    } finally {
      execSync("node scripts/generate-content-manifest.mjs", { stdio: "pipe" });
    }
  });

  it("그래프 간선은 방향 무관하게 한 쌍당 하나 (A→B·B→A 가 같은 선을 두 번 그리지 않음)", () => {
    const keys = full.graph.edges.map((e) => [e.source, e.target].sort().join("\u0000"));
    expect(keys.length - new Set(keys).size).toBe(0);
  });

  it("정적 경로에는 archived 도 포함된다 (옛 링크 404 방지)", () => {
    const slugs = new Set(getAllSlugs());
    for (const s of archivedSlugs) expect(slugs.has(s)).toBe(true);
  });

  it("통합 표기가 있는 archived 는 연쇄를 따라 공개 엔트리로 해석된다", () => {
    const publicSlugs = new Set(getManifest().entries.map((e) => e.slug));
    for (const s of archivedSlugs) {
      if (!getMergedInto(getEntry(s)?.frontmatter.description)) continue;
      const target = resolveMergeTarget(s);
      expect(target && publicSlugs.has(target), `${s} → ${target}`).toBe(true);
    }
  });

  it("연쇄 통합(A→B→C)도 최종 공개 엔트리로 간다", () => {
    // 특정 slug 를 기대값으로 고정하지 않는다 — 최종 대상이 다시 통합되면 연쇄가 길어져 값이 바뀐다 (cycle 1714)
    const archived = new Set(archivedSlugs);
    const chained = archivedSlugs.filter((s) => {
      const direct = getMergedInto(getEntry(s)?.frontmatter.description);
      return direct !== null && archived.has(direct);
    });
    expect(chained.length).toBeGreaterThan(0);
    for (const s of chained) {
      const direct = getMergedInto(getEntry(s)?.frontmatter.description);
      const target = resolveMergeTarget(s);
      expect(target, `${s} → ${direct} → ${target}`).not.toBe(direct);
      expect(target && !archived.has(target), `${s} → ${target}`).toBe(true);
    }
  });
});

describe("getMergedInto", () => {
  it("통합 표기에서 slug 를 뽑는다", () => {
    expect(getMergedInto("설명. (중복 — agents/foo-bar 로 통합, cycle 1638 curate)")).toBe("agents/foo-bar");
  });
  it("표기가 없으면 null", () => {
    expect(getMergedInto("그냥 설명")).toBeNull();
    expect(getMergedInto(undefined)).toBeNull();
  });
  it("실제 archived 중 '중복 —' 표기가 있는 글은 전부 통합 대상을 읽는다 (cycle 1985 — '으로 통합'·'Phase 4 로 통합' 2편이 못 읽혀 안내 없이 끝남)", () => {
    const unreadable = getFullManifest()
      .entries.filter((e) => e.frontmatter.status === "archived" && /중복\s*—/.test(e.frontmatter.description ?? ""))
      .filter((e) => !getMergedInto(e.frontmatter.description))
      .map((e) => e.slug);
    expect(unreadable).toEqual([]);
  });
});
