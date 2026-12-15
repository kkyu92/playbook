import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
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
});
