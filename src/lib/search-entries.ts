import type { WikiEntry } from "./schema";

export interface SearchEntry {
  slug: string;
  title: string;
  category: string;
  description: string;
  tags: string[];
}

export const SEARCH_INDEX_URL = "/search-index.json";

export function toSearchEntries(entries: Pick<WikiEntry, "slug" | "frontmatter">[]): SearchEntry[] {
  return entries.map((e) => ({
    slug: e.slug,
    title: e.frontmatter.title,
    category: e.frontmatter.category,
    description: e.frontmatter.description,
    tags: e.frontmatter.tags ?? [],
  }));
}
