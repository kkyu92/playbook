import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import sitemap from "@/app/sitemap";
import { getManifest } from "@/lib/content";

// cycle 1840: sitemap 에 src/app 에 없는 /about 이 실려 크롤러가 404 를 받았고, /wiki·/timeline 등 실제 페이지는 빠져 있었다.
describe("sitemap", () => {
  const urls = sitemap().map((u) => new URL(u.url).pathname);

  it("정적 URL 은 모두 src/app 에 page.tsx 가 있는 라우트", () => {
    const statics = urls.filter((p) => !p.startsWith("/wiki/"));
    const missing = statics.filter((p) => !fs.existsSync(path.join(process.cwd(), "src", "app", p, "page.tsx")));
    expect(missing).toEqual([]);
  });

  it("글 URL 은 공개 manifest 와 1:1 (보관 글 제외, 중복 없음)", () => {
    const wiki = urls.filter((p) => p.startsWith("/wiki/")).map((p) => p.slice("/wiki/".length));
    expect(new Set(wiki).size).toBe(wiki.length);
    expect([...wiki].sort()).toEqual(getManifest().entries.map((e) => e.slug).sort());
  });
});
