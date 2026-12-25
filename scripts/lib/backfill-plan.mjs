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
  // Step 3: 이번 계획이 만든 cap 초과분만 축출 (반대편도 제거).
  // 원래부터 cap 을 넘던 글은 그 길이를 한도로 본다 (cycle 1921). 그 초과분은 머지 union·curate 통합처럼
  // 사람이 합친 연결이고, 예전에는 여기서 cap 까지 깎으면서 반대편 글이 직접 걸어 둔 연결까지 지웠다
  // (2026-12-26 dry-run: 5편에서 12개 축출, 그중 4개는 한도 안의 상대 글 쪽 연결). generate-lesson 의
  // 역링크 한도(cycle 1920)와 같은 규칙. Step 2 가 가득 찬 글에 넣지 않으므로 지금은 축출이 일어나지 않는다 —
  // Step 2 규칙이 바뀌어도 새 초과분만 잘리도록 남겨 둔 안전망이다.
  const evictions = [];
  for (const w of working) {
    if (w.archived) continue;
    const before = Array.isArray(w.original.frontmatter.connections)
      ? w.original.frontmatter.connections.length
      : 0;
    const limit = Math.max(MAX_CONNECTIONS, before);
    while (w.newConnections.length > limit) {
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
