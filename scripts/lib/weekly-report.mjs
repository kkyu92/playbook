// 주간 리포트 집계 대상 고르기.
//
// 1) 주간 리포트 자신은 빼야 한다. 넣으면 생성 글이 0편인 주에도 "1개" 로 나와
//    "파이프라인 점검 필요" 경고가 가려진다 (46~50주차 5주 연속, cycle 1814 대조).
// 2) frontmatter 날짜만 보면 늦게 main 에 들어온 글이 어느 리포트에도 안 잡힌다
//    (11월 날짜 글 63편이 12-10 에 한꺼번에 들어와 누락). 이번 주에 main 에
//    추가된 글도 함께 센다.

const WEEKLY_REPORT_SLUG = /^reports\/week-\d{4}-\d{2}$/;

export function isWeeklyReport(entry) {
  if (WEEKLY_REPORT_SLUG.test(entry.slug)) return true;
  const tags = entry.frontmatter?.tags;
  return Array.isArray(tags) && tags.includes("weekly-report");
}

/** content/ 아래 경로를 manifest slug 로 (content/agents/x.mdx → agents/x) */
export function pathToSlug(filePath) {
  const m = /^content\/(.+)\.mdx?$/.exec(filePath.trim());
  return m ? m[1] : null;
}

/**
 * @param {Array<{slug:string, frontmatter:{date?:string}}>} entries
 * @param {{startStr:string, endStr:string, landedSlugs?:Set<string>}} opts
 * @returns {Array<{entry:object, late:boolean}>} late = 날짜는 기간 밖이지만 이번 주에 main 에 들어온 글
 */
export function selectWeekEntries(entries, { startStr, endStr, landedSlugs = new Set() }) {
  const out = [];
  for (const e of entries) {
    if (isWeeklyReport(e)) continue;
    const d = String(e.frontmatter?.date ?? "").slice(0, 10);
    const dated = d >= startStr && d <= endStr;
    const landed = landedSlugs.has(e.slug);
    if (dated || landed) out.push({ entry: e, late: !dated });
  }
  return out;
}
