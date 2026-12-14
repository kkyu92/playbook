/**
 * lint 보고서의 대량 목록 (Stale / JIT Unused) 요약.
 *
 * 수백 건짜리 목록을 그대로 찍으면 보고서 대부분이 목록이 되어 위쪽 요약과
 * 조치 가능한 섹션 (Semantic Dup, Grave Candidates) 이 묻힌다 (cycle 1709: 1290줄 중 1240줄).
 * 기본은 카테고리별 건수 + 오래된 순 상위 N, 전체 목록은 --full.
 *
 * 하드 검사 (orphan / isolated / archived link 등 --strict 대상) 에는 쓰지 않는다 —
 * 그쪽은 전부 고쳐야 하므로 항상 전체를 보여준다.
 */

/** slug 의 첫 경로 조각별 건수, 많은 순 (동률은 이름순). */
export function categoryBreakdown(items) {
  const counts = new Map();
  for (const item of items) {
    const cat = item.slug.includes("/") ? item.slug.split("/")[0] : "(root)";
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * 보여줄 항목과 숨긴 건수.
 * full 이거나 top 이하면 원래 순서 그대로 전부. 아니면 오래된 순 (days 내림차순, 동률은 slug순) 상위 top.
 */
export function bulkView(items, { top, full = false }) {
  if (full || items.length <= top) return { shown: items, hidden: 0, truncated: false };
  const sorted = [...items].sort((a, b) => b.days - a.days || a.slug.localeCompare(b.slug));
  return { shown: sorted.slice(0, top), hidden: items.length - top, truncated: true };
}
