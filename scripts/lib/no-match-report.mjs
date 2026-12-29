/**
 * search-hits.json 의 noMatch 기록 → 보고서용 분류.
 *
 * 점수 잣대가 검색 방식마다 다르다 (cycle 1866):
 *   - 의미 검색 (mode 없음 또는 "semantic"): 코사인, 통과 기준 SEMANTIC_THRESHOLD
 *   - 키워드 검색 (mode "keyword"): 단어 coverage 0~1, 통과 기준 DEFAULT_MIN_COVERAGE
 * 한 잣대로 나누면 키워드 coverage 0.49 (기준 바로 밑) 가 "완전 부재" 로 분류된다.
 *
 * "거의 매칭" = 방식별 NEAR 경계 이상. 예전엔 의미 검색 ≥ 0.85 였는데, 기준이 0.87 → 0.85 로
 * 내려간 뒤로는 noMatch 가 정의상 0.85 미만이라 그 구간이 비어 한 번도 출력되지 않았다.
 * 비율(기준의 90%)로 두지 않는 이유: 코사인은 무관한 질문도 0.82 안팎에 몰려 0.765 경계면 전부 "거의".
 *   - semantic 0.80: 원래 "완전 부재" 경계 (cycle 1044) 그대로
 *   - keyword 0.4: 질문 단어 idf 가중 40% 이상이 한 청크에 있음 — 기준 (DEFAULT_MIN_COVERAGE 0.6) 까지 단어 한두 개 차이
 */
import { DEFAULT_MIN_COVERAGE } from "./keyword-search.mjs";

export const SEMANTIC_THRESHOLD = 0.85; // scripts/search.mjs SCORE_THRESHOLD 와 같게
export const NEAR = { semantic: 0.8, keyword: 0.4 };

export function thresholdFor(mode) {
  return mode === "keyword" ? DEFAULT_MIN_COVERAGE : SEMANTIC_THRESHOLD;
}

export function nearFor(mode) {
  return mode === "keyword" ? NEAR.keyword : NEAR.semantic;
}

/**
 * @param {{ noMatchQueryCounts?: Record<string, number>, noMatchQueries?: Array<{query:string,timestamp?:string,topScore?:number|null,mode?:string}> }} data
 * rescore (cycle 1867): 키워드 기록을 지금 위키로 다시 잰다 — (query) => coverage | null.
 * 사이클은 "검색 실패 → 그 주제로 글 작성" 순서로 일하는데 기록은 그대로 남아, 보고서가 이미 쓴 주제를
 * "완전 부재" 로 다음 사이클에 추천했다 (1855 가 feedback-sync 글을 고친 뒤에도 1866 이 그 주제를 추천).
 * 지금 기준을 넘으면 kind "resolved" — topK 자리를 차지하지 않고 맨 뒤에 붙는다. 못 넘으면 best 를 지금 값으로.
 * 의미 검색 기록은 이 PC 에서 다시 잴 수 없어 그대로 둔다.
 *
 * @param {{ topK?: number, minCount?: number, rescore?: (query: string) => number | null }} opts
 * @returns {Array<{ query: string, count: number, best: number|null, mode: string, lastSeen: string|null, kind: "near"|"absent"|"unknown"|"resolved" }>}
 */
export function rankNoMatch(data, { topK = 20, minCount = 1, rescore } = {}) {
  const counts = data.noMatchQueryCounts ?? {};
  const info = {};
  for (const item of data.noMatchQueries ?? []) {
    const cur = (info[item.query] ??= { best: null, mode: "semantic", lastSeen: null });
    if (item.topScore != null && (cur.best == null || item.topScore > cur.best)) cur.best = item.topScore;
    if (item.mode) cur.mode = item.mode; // 마지막 기록의 방식
    if (item.timestamp && (cur.lastSeen == null || item.timestamp > cur.lastSeen)) cur.lastSeen = item.timestamp;
  }

  const rows = Object.entries(counts)
    .filter(([, count]) => count >= minCount)
    .map(([query, count]) => {
      let { best = null, mode = "semantic", lastSeen = null } = info[query] ?? {};
      if (rescore && mode === "keyword") {
        const now = rescore(query);
        if (now != null && now >= thresholdFor(mode)) return { query, count, best: now, mode, lastSeen, kind: "resolved" };
        if (now != null) best = now;
      }
      let kind = "unknown";
      if (best != null) kind = best >= nearFor(mode) ? "near" : "absent";
      return { query, count, best, mode, lastSeen, kind };
    })
    // 횟수 많은 순, 같으면 최근 것 먼저 — 오래된 순이면 동점일 때 새 질문이 topK 밖으로 밀린다
    .sort((a, b) => b.count - a.count || (b.lastSeen ?? "").localeCompare(a.lastSeen ?? ""));
  return [...rows.filter((r) => r.kind !== "resolved").slice(0, topK), ...rows.filter((r) => r.kind === "resolved")];
}
