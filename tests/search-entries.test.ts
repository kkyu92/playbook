import { describe, expect, it } from "vitest";
import { toSearchEntries } from "@/lib/search-entries";
import { getManifest } from "@/lib/content";

// 검색창은 빈 검색어일 때 앞 8개를 "최근 엔트리" 로 보여 준다.
// manifest 순서(slug 가나다순)를 그대로 쓰면 agents/ 글 8개가 날짜와 무관하게 나왔다 (cycle 1903).
const fm = (date: string) =>
  ({ title: date, category: "agents", description: "", tags: [], date }) as never;

describe("toSearchEntries", () => {
  it("최신 글부터 — 같은 날짜는 slug 순", () => {
    const out = toSearchEntries([
      { slug: "a/old", frontmatter: fm("2026-01-01") },
      { slug: "z/new", frontmatter: fm("2026-12-01") },
      { slug: "b/new", frontmatter: fm("2026-12-01") },
    ]);
    expect(out.map((e) => e.slug)).toEqual(["b/new", "z/new", "a/old"]);
  });

  it("입력 배열을 바꾸지 않는다", () => {
    const input = [
      { slug: "a", frontmatter: fm("2026-01-01") },
      { slug: "b", frontmatter: fm("2026-12-01") },
    ];
    toSearchEntries(input);
    expect(input.map((e) => e.slug)).toEqual(["a", "b"]);
  });

  it("실제 manifest — '최근 엔트리' 8개가 공개 글 중 가장 최근 날짜", () => {
    const entries = getManifest().entries;
    const bySlug = new Map(entries.map((e) => [e.slug, e.frontmatter.date]));
    const top = toSearchEntries(entries).slice(0, 8).map((e) => bySlug.get(e.slug));
    const newest = entries.map((e) => e.frontmatter.date).sort().reverse().slice(0, 8);
    expect(top).toEqual(newest);
  });
});
