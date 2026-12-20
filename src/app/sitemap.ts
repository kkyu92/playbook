import type { MetadataRoute } from "next";
import { getManifest } from "@/lib/content";

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://playbook-virid-xi.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const manifest = getManifest();

  const wikiEntries = manifest.entries.map((entry) => ({
    url: `${BASE_URL}/wiki/${entry.slug}`,
    lastModified: new Date(entry.frontmatter.date),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  // 정적 페이지 — 실제 src/app 라우트만 (tests/sitemap.test.ts 가 폴더 존재 대조. cycle 1840: 없는 /about 이 404 로 실려 있었음)
  const pages: Array<{ path: string; changeFrequency: "daily" | "weekly"; priority: number }> = [
    { path: "", changeFrequency: "daily", priority: 1 },
    { path: "/wiki", changeFrequency: "daily", priority: 0.9 },
    { path: "/timeline", changeFrequency: "daily", priority: 0.6 },
    { path: "/dashboard", changeFrequency: "daily", priority: 0.6 },
    { path: "/harness-journal", changeFrequency: "weekly", priority: 0.5 },
    { path: "/projects", changeFrequency: "weekly", priority: 0.5 },
  ];

  return [
    ...pages.map((p) => ({
      url: `${BASE_URL}${p.path}`,
      lastModified: new Date(),
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    })),
    ...wikiEntries,
  ];
}
