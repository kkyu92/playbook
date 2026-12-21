/**
 * backfill-bidirectional 계획 — 순수 함수 (scripts/backfill-bidirectional.mjs 가 사용, 테스트 대상).
 * 보관 entry 제외·상한 도달 시 역방향 skip 규칙의 배경은 그 스크립트 머리 주석 (cycle 1846).
 */
import { validateConnections, MAX_CONNECTIONS } from "./bidirectional-sync.mjs";
import { isArchived } from "./entry-status.mjs";

/**
 * entries → { working, addedCount, evictions }. 파일은 쓰지 않는다.
 * working[i].newConnections 가 계획된 connections. 보관 entry 는 원래 값 그대로.
 */
export function planBackfill(entries, log = () => {}) {
  const allSlugs = entries.map((e) => e.slug);

  // 정규화된 카피 (원본 frontmatter 보존)
  const working = entries.map((e) => ({
    slug: e.slug,
    original: e,
    newConnections: Array.isArray(e.frontmatter.connections)
      ? [...e.frontmatter.connections]
      : [],
    newSource: e.frontmatter.source || "manual",
    archived: isArchived(e),
  }));
  const bySlug = new Map(working.map((w) => [w.slug, w]));

  // Step 1: invalid connection 제거 (manifest 에 없는 slug)
  for (const w of working) {
    if (w.archived) continue;
    const before = w.newConnections.length;
    w.newConnections = validateConnections(w.newConnections, allSlugs);
    if (w.newConnections.length !== before) {
      log(`  🧹 ${w.slug}: invalid connection ${before - w.newConnections.length}개 제거`);
    }
  }

  // Step 2: 양방향 정규화
  let addedCount = 0;
  for (const source of working) {
    if (source.archived) continue;
    for (const targetSlug of [...source.newConnections]) {
      const target = bySlug.get(targetSlug);
      if (!target || target.archived) continue;
      if (target.newConnections.length >= MAX_CONNECTIONS) continue;
      if (!target.newConnections.includes(source.slug)) {
        target.newConnections.push(source.slug);
        addedCount++;
      }
    }
  }
  // Step 3: cap 초과 축출 (반대편도 제거)
  const evictions = [];
  for (const w of working) {
    if (w.archived) continue;
    while (w.newConnections.length > MAX_CONNECTIONS) {
      const candidates = w.newConnections
        .map((slug) => {
          const ent = bySlug.get(slug)?.original;
          const lv =
            ent?.frontmatter?.last_verified || ent?.frontmatter?.date || "1970-01-01";
          return { slug, lv };
        })
        .sort((a, b) => {
          if (a.lv !== b.lv) return a.lv.localeCompare(b.lv);
          return b.slug.localeCompare(a.slug);
        });
      const toEvict = candidates[0].slug;
      w.newConnections = w.newConnections.filter((s) => s !== toEvict);
      const other = bySlug.get(toEvict);
      if (other && !other.archived) {
        other.newConnections = other.newConnections.filter((s) => s !== w.slug);
      }
      evictions.push({ from: w.slug, evicted: toEvict });
    }
  }
  return { working, addedCount, evictions };
}
