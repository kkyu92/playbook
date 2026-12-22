// 주간 리포트 집계 대상 고르기.
//
// 1) 주간 리포트 자신은 빼야 한다. 넣으면 생성 글이 0편인 주에도 "1개" 로 나와
//    "파이프라인 점검 필요" 경고가 가려진다 (46~50주차 5주 연속, cycle 1814 대조).
// 2) 보관(archived)된 글도 뺀다. 통합·중복 정리로 치운 글이 "이번 주 학습" 으로 세어지고
//    리포트가 보관 글로 링크된다 (52주차: reports 정리분 2편, cycle 1844 대조).
// 3) frontmatter 날짜만 보면 늦게 main 에 들어온 글이 어느 리포트에도 안 잡힌다
//    (11월 날짜 글 63편이 12-10 에 한꺼번에 들어와 누락). 이번 주에 main 에
//    추가된 글도 함께 센다.

import { KNOWLEDGE_CATEGORIES } from "./categories.mjs";
import { isArchived } from "./entry-status.mjs";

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
    if (isArchived(e)) continue;
    const d = String(e.frontmatter?.date ?? "").slice(0, 10);
    const dated = d >= startStr && d <= endStr;
    const landed = landedSlugs.has(e.slug);
    if (dated || landed) out.push({ entry: e, late: !dated });
  }
  return out;
}

/**
 * "다음 주 추천" — 이번 주 글이 0편인 지식 카테고리를, 활성 글이 적은 순으로.
 *
 * 이전 구현은 manifest 에 등장한 카테고리를 등장 순서대로 앞 3개만 골랐다.
 * - reports(주간 리포트 폴더)도 후보라 "reports 카테고리에 학습이 없습니다" 가 나옴 (21·22·45주차)
 * - 등장 순서가 고정이라 매주 android-ai 가 1순위 — 얇은 카테고리를 알려 주는 기능이 아니었다
 * 기준은 coverage-analyzer 와 같은 KNOWLEDGE_CATEGORIES (cycle 1841·1842).
 *
 * @param {Array<{frontmatter:{category?:string,status?:string}}>} entries manifest 전체
 * @param {Array<{frontmatter:{category?:string}}>} weekEntries selectWeekEntries 결과의 entry
 * @returns {Array<{category:string, active:number}>}
 */
export function recommendCategories(entries, weekEntries, limit = 3) {
  const thisWeek = new Set(weekEntries.map((e) => e.frontmatter?.category));
  const active = new Map(KNOWLEDGE_CATEGORIES.map((c) => [c, 0]));
  for (const e of entries) {
    const c = e.frontmatter?.category;
    if (active.has(c) && !isArchived(e)) active.set(c, active.get(c) + 1);
  }
  return KNOWLEDGE_CATEGORIES.filter((c) => !thisWeek.has(c))
    .map((c) => ({ category: c, active: active.get(c) }))
    .sort((a, b) => a.active - b.active)
    .slice(0, limit);
}
