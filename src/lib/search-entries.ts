import type { WikiEntry } from "./schema";

export interface SearchEntry {
  slug: string;
  title: string;
  category: string;
  description: string;
  tags: string[];
}

export const SEARCH_INDEX_URL = "/search-index.json";

/**
 * 검색 목록은 최신 글부터 — 검색창은 빈 검색어일 때 앞 8개를 "최근 엔트리" 로 보여 주고,
 * 검색 결과도 앞에서 8개를 자른다. manifest 는 slug 가나다순이라 그대로 두면
 * "최근 엔트리" 자리에 agents/ 글 8개가 날짜와 무관하게 나왔다 (cycle 1903).
 */
export function toSearchEntries(entries: Pick<WikiEntry, "slug" | "frontmatter">[]): SearchEntry[] {
  return [...entries]
    .sort(
      (a, b) =>
        (b.frontmatter.date ?? "").localeCompare(a.frontmatter.date ?? "") || a.slug.localeCompare(b.slug)
    )
    .map((e) => ({
      slug: e.slug,
      title: e.frontmatter.title,
      category: e.frontmatter.category,
      description: e.frontmatter.description,
      tags: e.frontmatter.tags ?? [],
    }));
}
