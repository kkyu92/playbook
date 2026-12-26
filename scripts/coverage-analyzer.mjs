/**
 * Coverage Analyzer — 위키 커버리지/갭/staleness 분석 모듈.
 *
 * 설계 근거: CEO plan 2026-04-21-geeknews-pipeline-pivot (E5 독립 모듈화)
 * 목적: (1) daily-lesson 이 gap 기반 주제 추천 시 호출, (2) /dashboard 가 지표 표시 시 호출, (3) 워커 재사용 가능.
 *
 * 순수 함수 — side effect 0, 테스트 쉬움.
 *
 * Dynamic target: max(8, floor(median(entry_counts)))
 *   - 초반: 8 이 floor 로 작동 (현재 16 entries 면 median 낮음)
 *   - 성숙: median 이 커지면서 자동 상향 → 무한 성장 목표 정렬
 *
 * Gap ranking formula (cycle 1697 재설계):
 *   score(category) = (target - min(active_count, target)) * 3 * demand(category)
 *
 *   - active_count: status=archived 제외. archived 는 "버린 주제" 라 커버리지가 아님.
 *   - demand: 카테고리 엔트리 중 JIT 검색에 한 번이라도 걸린 비율을, 가장 많이 쓰이는
 *     카테고리 대비로 정규화 → DEMAND_FLOOR + (1 - DEMAND_FLOOR) * rate / maxRate.
 *     hitSlugs 미제공 시 1 (순수 크기 갭).
 *   - confidence 결손 / staleness 는 지표로만 노출하고 점수에서 뺐다. 새 엔트리를 만든다고
 *     기존 엔트리의 confidence·last_verified 가 오르지 않으므로 gap-pull 의 근거가 될 수 없다.
 *     예전 공식은 결손을 "합" 으로 더해 엔트리가 많은 카테고리일수록 점수가 커졌고,
 *     gap-pull 이 만든 confidence 1 엔트리가 다시 결손을 키우는 양의 피드백 폭주였다
 *     (2026-12 실측: agents 264개·hit 15% 가 525점 1위, 엔트리 16개 시절 상속 공식).
 *   - 모든 카테고리가 target 이상이면 gaps = [] → gap-pull 은 생성하지 않는다 (self-gating).
 *
 *   tiebreak: 카테고리 알파벳 ASC
 */

import { KNOWLEDGE_CATEGORIES } from "./lib/categories.mjs";
import { isSeriesEntry, resolveMovedHits } from "./lib/wiki-grave.mjs";
import { isArchived } from "./lib/entry-status.mjs";
import { isMain } from "./lib/is-main.mjs";

// reports 는 주간 리포트·회고 스냅샷 폴더라 지식 커버리지가 아니다 (lint 의 isSeriesEntry 가 reports/ 전체를
// 정리 대상에서 빼는 것과 같은 기준). 넣으면 (1) 주간 리포트가 harness-engineering 에 있던 동안 reports 가
// 늘 갭으로 잡혀 gap-pull 이 "AI 성과 리포팅" 변주를 15편 만들고 그중 8편이 중복 보관됐고 (7-02 ~ 12-18),
// (2) cycle 1840 에 주간 리포트 34편이 reports 로 옮겨진 뒤로는 그 스냅샷이 커버리지로 세어져 target 을
// 끌어내렸다 (44, 빼면 51). cycle 1841.
// 제외 목록은 lib/categories.mjs 의 KNOWLEDGE_CATEGORIES 한 곳 (scout·생성기와 같은 기준, cycle 1842).
const COVERAGE_CATEGORIES = KNOWLEDGE_CATEGORIES;

const TARGET_FLOOR = 8;
const STALE_MONTHS = 6;
// 한 번도 검색에 안 쓰인 카테고리도 완전히 동결하지 않는 탐색 하한.
// 0 이면 새 카테고리가 영영 못 자라고 (hit 는 엔트리가 있어야 생김), 1 이면 수요 무시.
const DEMAND_FLOOR = 0.25;

/**
 * @param {object} manifest — { entries: Array<{ slug, frontmatter: { category, confidence, last_verified, date, source, status } }> }
 * @param {object} [opts]
 * @param {Iterable<string>} [opts.hitSlugs] — data/search-hits.json `hits` 의 slug 들 (소비 신호)
 * @returns {object} coverage analysis
 */
export function analyzeCoverage(manifest, { hitSlugs } = {}) {
  const entries = (manifest?.entries || []).filter((e) => !isArchived(e));
  // 카테고리 이동 뒤 옛 경로에 남은 hit 도 지금 카테고리의 소비로 센다 (cycle 1865).
  // 보관 글까지 넣어야 보관 글 자신의 hit 가 같은 이름의 다른 글로 옮겨지지 않는다
  const allSlugs = (manifest?.entries || []).map((e) => e.slug);
  const hitSet = hitSlugs
    ? new Set(Object.keys(resolveMovedHits(Object.fromEntries([...hitSlugs].map((s) => [s, 1])), allSlugs)))
    : null;
  const now = new Date();

  // 카테고리별 집계
  const byCategory = {};
  for (const cat of COVERAGE_CATEGORIES) {
    byCategory[cat] = { name: cat, entries: [], count: 0 };
  }
  // journal · reports 는 커버리지 대상이 아님 (series)
  for (const e of entries) {
    const cat = e.frontmatter.category;
    if (!byCategory[cat]) continue; // journal · reports 제외
    byCategory[cat].entries.push(e);
    byCategory[cat].count++;
  }

  const counts = Object.values(byCategory).map((c) => c.count);
  const target = computeTarget(counts);

  // 카테고리별 소비율 (검색 hit 된 엔트리 비율)
  const hitRateOf = (bucket) =>
    hitSet && bucket.count > 0
      ? bucket.entries.filter((e) => hitSet.has(e.slug)).length / bucket.count
      : null;
  const maxHitRate = Math.max(0, ...Object.values(byCategory).map((b) => hitRateOf(b) ?? 0));

  // 각 카테고리 메트릭 계산
  const categories = COVERAGE_CATEGORIES.map((name) => {
    const bucket = byCategory[name];
    const count = bucket.count;
    const confs = bucket.entries.map((e) => e.frontmatter.confidence || 0);
    const avgConfidence = count > 0 ? confs.reduce((a, b) => a + b, 0) / count : 0;
    const lowConfidenceCount = confs.filter((c) => c < 3).length;
    const confidenceDeficit = confs.reduce(
      (acc, c) => acc + (c < 3 ? 3 - c : 0),
      0,
    );

    // oldest last_verified (없으면 date 로 fallback)
    const verifiedDates = bucket.entries.map((e) => e.frontmatter.last_verified || e.frontmatter.date);
    const oldestVerified = verifiedDates.sort()[0] || null;
    const monthsStale = oldestVerified ? monthsSince(oldestVerified, now) : 0;

    const hitRate = hitRateOf(bucket);
    const demand = computeDemand(hitRate, maxHitRate);
    const gapScore = computeGapScore({ count, target, demand });

    const status = determineStatus(count, target);

    return {
      name,
      count,
      avgConfidence: round(avgConfidence, 2),
      lowConfidenceCount,
      confidenceDeficit,
      oldestVerified,
      monthsStale,
      hitRate: hitRate === null ? null : round(hitRate, 2),
      demand,
      gapScore,
      status, // "empty" | "low" | "ok" | "over"
    };
  });

  // Top gaps (score 높은 순, tiebreak 알파벳)
  const gaps = [...categories]
    .filter((c) => c.gapScore > 0)
    .sort((a, b) => {
      if (b.gapScore !== a.gapScore) return b.gapScore - a.gapScore;
      return a.name.localeCompare(b.name);
    });

  // Stale entries (last_verified > 6 months)
  // journal(append-only) · reports(주간 스냅샷) · series 는 last_verified 를 갱신하는 대상이 아니라
  // 오래될수록 정상. 넣으면 대시보드 상단이 Journal 000~002 로 채워지고 건수 70건이 부풀려졌다
  // (cycle 1835 실측 348 → 278). lint Stale 과 같은 제외 기준 (wiki-grave curatableEntries, cycle 1640).
  const staleEntries = entries
    .filter((e) => !isSeriesEntry(e))
    .filter((e) => {
      const lv = e.frontmatter.last_verified || e.frontmatter.date;
      if (!lv) return false;
      return monthsSince(lv, now) >= STALE_MONTHS;
    })
    .sort((a, b) => {
      const av = a.frontmatter.last_verified || a.frontmatter.date;
      const bv = b.frontmatter.last_verified || b.frontmatter.date;
      return av.localeCompare(bv); // 오래된 순
    });

  // Source mix
  const sourceMix = { scout: 0, "gap-pull": 0, manual: 0 };
  for (const e of entries) {
    const src = e.frontmatter.source || "manual";
    if (src in sourceMix) sourceMix[src]++;
  }

  // Balance — 편향도. 높을수록 균형.
  // 공식: 1 - (max-min) / (max + 1). max 0 이면 0.
  const maxCount = Math.max(...counts, 0);
  const minCount = Math.min(...counts);
  const balance = maxCount > 0 ? round(1 - (maxCount - minCount) / (maxCount + 1), 2) : 0;
  const topCategory = categories.reduce((a, b) => (b.count > a.count ? b : a), categories[0]);
  const balanceLabel = balance < 0.3
    ? `${topCategory.name} 편향`
    : balance < 0.7
      ? "성장 중"
      : "균형 유지";

  return {
    totalEntries: entries.length,
    target,
    targetFloor: TARGET_FLOOR,
    balance,
    balanceLabel,
    categories,
    gaps,
    staleEntries,
    sourceMix,
  };
}

/**
 * target = max(8, floor(median(counts)))
 * 초반: 8 이 floor. 성숙: median 이 커지면 자동 상향.
 */
export function computeTarget(counts) {
  if (counts.length === 0) return TARGET_FLOOR;
  const sorted = [...counts].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.max(TARGET_FLOOR, Math.floor(median));
}

export function computeGapScore({ count, target, demand = 1 }) {
  const sizePart = (target - Math.min(count, target)) * 3;
  return round(sizePart * demand, 2);
}

/**
 * hitRate null (소비 데이터 없음 / 빈 카테고리) 또는 maxHitRate 0 → 1 (수요 판단 불가 = 크기 갭만).
 */
export function computeDemand(hitRate, maxHitRate) {
  if (hitRate === null || hitRate === undefined || !(maxHitRate > 0)) return 1;
  return round(DEMAND_FLOOR + (1 - DEMAND_FLOOR) * (hitRate / maxHitRate), 2);
}

function determineStatus(count, target) {
  if (count === 0) return "empty";
  if (count < target * 0.5) return "low"; // 50% 미만
  if (count <= target) return "ok";
  return "over";
}

function monthsSince(isoDate, now) {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return 0;
  const months = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  return Math.max(0, months);
}

function round(n, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

export { TARGET_FLOOR, DEMAND_FLOOR, COVERAGE_CATEGORIES };

// CLI smoke test: node scripts/coverage-analyzer.mjs
if (isMain(import.meta.url)) {
  const fs = await import("fs");
  const path = await import("path");
  const manifestPath = path.join(process.cwd(), "src", "generated", "content-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const hitsPath = path.join(process.cwd(), "data", "search-hits.json");
  const hitSlugs = fs.existsSync(hitsPath)
    ? Object.keys(JSON.parse(fs.readFileSync(hitsPath, "utf8")).hits || {})
    : undefined;
  const result = analyzeCoverage(manifest, { hitSlugs });
  console.log(JSON.stringify(result, null, 2));
}
