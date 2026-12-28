import fs from "fs";
import path from "path";
import matter from "gray-matter";
import type { ContentManifest, Frontmatter, WikiEntry } from "./schema";
import { getMergedInto as getMergedIntoShared } from "../../scripts/lib/archived-links.mjs";

const CONTENT_DIR = path.join(process.cwd(), "content");
const MANIFEST_PATH = path.join(
  process.cwd(),
  "src",
  "generated",
  "content-manifest.json"
);

let _fullManifestCache: ContentManifest | null = null;
let _publicManifestCache: ContentManifest | null = null;

/** 디스크의 manifest 원본 — archived 포함. admin 과 정적 경로 생성 전용. */
export function getFullManifest(): ContentManifest {
  if (!_fullManifestCache) {
    const raw = fs.readFileSync(MANIFEST_PATH, "utf-8");
    _fullManifestCache = JSON.parse(raw) as ContentManifest;
  }
  return _fullManifestCache!;
}

export const isArchived = (fm: Pick<Frontmatter, "status">) => fm.status === "archived";

/**
 * 공개 화면용 manifest — archived(중복/통합 산물) 엔트리를 entries 에서 뺀다.
 * 목록·사이드바·사이트맵·RSS·검색·연결 카드가 모두 이 뷰를 쓴다.
 * archived 페이지 자체는 getAllSlugs() 로 계속 생성되어 옛 링크(주간 리포트 등)가 깨지지 않는다.
 */
export function getManifest(): ContentManifest {
  if (!_publicManifestCache) {
    const full = getFullManifest();
    // 그래프도 같이 거른다 — 생성기의 archived 제외는 NODE_ENV=production 일 때만 동작 (cycle 1838)
    const archived = new Set(full.entries.filter((e) => isArchived(e.frontmatter)).map((e) => e.slug));
    _publicManifestCache = {
      ...full,
      entries: full.entries.filter((e) => !archived.has(e.slug)),
      graph: {
        nodes: full.graph.nodes.filter((n) => !archived.has(n.id)),
        edges: full.graph.edges.filter((e) => !archived.has(e.source) && !archived.has(e.target)),
      },
    };
  }
  return _publicManifestCache!;
}

/** archived description 의 "(중복 — <slug> 로 통합" 표기에서 통합 대상 slug 추출. 없으면 null. 규칙은 scripts 와 한 벌. */
export function getMergedInto(description: string | undefined): string | null {
  return getMergedIntoShared(description);
}

/**
 * archived 엔트리의 최종 통합 대상(공개 엔트리) slug. 연쇄 통합(A→B→C, B 도 archived)을 끝까지 따라간다.
 * 통합 표기가 없거나, 대상이 없거나, 순환이면 null.
 */
export function resolveMergeTarget(slug: string): string | null {
  const bySlug = new Map(getFullManifest().entries.map((e) => [e.slug, e.frontmatter]));
  const seen = new Set<string>([slug]);
  let target = getMergedInto(bySlug.get(slug)?.description);
  while (target) {
    const fm = bySlug.get(target);
    if (!fm || seen.has(target)) return null;
    if (!isArchived(fm)) return target;
    seen.add(target);
    target = getMergedInto(fm.description);
  }
  return null;
}

export function getEntry(slug: string): WikiEntry | null {
  const filePath = path.join(CONTENT_DIR, `${slug}.mdx`);
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const { data, content } = matter(raw);
    return { slug, frontmatter: data as Frontmatter, content };
  } catch {
    return null;
  }
}

export function getAllSlugs(): string[] {
  const manifest = getFullManifest();
  return manifest.entries.map((e) => e.slug);
}

export interface SidebarEntry {
  slug: string;
  title: string;
  confidence: number;
}

export interface SidebarCategory {
  // series가 없는 일반 엔트리
  entries: SidebarEntry[];
  // frontmatter `series` 값으로 그룹화된 엔트리들 (예: "playbook-journal")
  // sidebar.tsx가 SERIES_LABELS와 매칭해서 sub-group으로 렌더
  subGroups: Record<string, SidebarEntry[]>;
}

export function getSidebarData(): Record<string, SidebarCategory> {
  const manifest = getManifest();
  const grouped: Record<string, SidebarCategory> = {};

  for (const entry of manifest.entries) {
    const cat = entry.frontmatter.category;
    if (!grouped[cat]) {
      grouped[cat] = { entries: [], subGroups: {} };
    }

    const sidebarEntry: SidebarEntry = {
      slug: entry.slug,
      title: entry.frontmatter.title,
      confidence: entry.frontmatter.confidence,
    };

    const series = entry.frontmatter.series;
    if (series) {
      // hasOwn: series 가 "constructor" 같은 이름이면 {} 의 prototype 값을 집어 .push 에서 죽는다 (cycle 1956)
      if (!Object.hasOwn(grouped[cat].subGroups, series)) {
        grouped[cat].subGroups[series] = [];
      }
      grouped[cat].subGroups[series].push(sidebarEntry);
    } else {
      grouped[cat].entries.push(sidebarEntry);
    }
  }

  return grouped;
}