#!/usr/bin/env node
/**
 * Wiki Grave 진단 — noMatch query 분석
 *
 * scripts/search.mjs 의 noMatchQueries / noMatchQueryCounts 박제 데이터를 읽어
 * 빠진 wiki entry topic 후보를 식별한다.
 *
 * 사용:
 *   node scripts/analyze-no-match.mjs [--top=20] [--minCount=2]
 *   node scripts/analyze-no-match.mjs --recheck   # 기록된 질문을 키워드 검색으로 재검사,
 *                                                 # 지금 걸리는 질문은 noMatch 기록에서 제거
 *                                                 # (hit/searched 카운터는 그대로 — 측정 오염 X)
 *
 * 출력:
 *   - top-K noMatch query (count desc)
 *   - 각 query 의 최고 점수 (얼마나 threshold 에서 벗어났는지)
 *   - 신규 entry / alias 작성 후보 sort
 */

import fs from "fs";
import path from "path";
import { clearResolvedQuery } from "./lib/no-match-ledger.mjs";
import { collectChunks } from "./lib/content-chunks.mjs";
import { keywordSearch } from "./lib/keyword-search.mjs";
import { rankNoMatch, thresholdFor, SEMANTIC_THRESHOLD, NEAR } from "./lib/no-match-report.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  })
);

const topK = args.top ? parseInt(args.top, 10) : 20;
const minCount = args.minCount ? parseInt(args.minCount, 10) : 1;

const HITS_FILE = path.join(process.cwd(), "data", "search-hits.json");

if (!fs.existsSync(HITS_FILE)) {
  console.error(`❌ ${HITS_FILE} 부재 — 검색 1회 이상 실행 후 다시 시도`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(HITS_FILE, "utf-8"));

if (args.recheck) {
  const { chunks } = collectChunks();
  const queries = Object.keys(data.noMatchQueryCounts ?? {});
  const resolved = [];
  for (const q of queries) {
    const { results } = keywordSearch(q, chunks, { topK: 1 });
    if (results.length > 0) {
      clearResolvedQuery(data, q);
      resolved.push(`${q} → ${results[0].slug}`);
    }
  }
  fs.writeFileSync(HITS_FILE, JSON.stringify(data, null, 2));
  console.log(`# recheck: ${queries.length} 질문 중 ${resolved.length} 개가 지금 검색에 걸림 → noMatch 기록에서 제거\n`);
  for (const line of resolved) console.log(`  - ${line}`);
  console.log("");
}

const queryCounts = data.noMatchQueryCounts ?? {};
const queryLog = data.noMatchQueries ?? [];

if (Object.keys(queryCounts).length === 0) {
  console.log("# noMatch query 박제 데이터 부재");
  console.log("");
  console.log(`legacy noMatch counter: ${data.noMatch ?? 0}`);
  console.log("");
  console.log("→ search.mjs noMatch query 박제 patch 적용 (cycle 1044 mid-review) 후 데이터 축적 대기.");
  console.log("→ baseline noMatch count 만 보존됨 (query 텍스트 미박제).");
  console.log("");
  console.log("다음 사이클부터 자연 발화 noMatch query 박제. N=20~50 축적 후 본 분석 의미 있음.");
  process.exit(0);
}

// 키워드 기록은 지금 위키로 다시 잰다 — 기록 뒤에 쓴 글로 이미 걸리는 질문을 "부재" 로 추천하지 않게 (cycle 1867)
const { chunks } = collectChunks();
const rescore = (q) => keywordSearch(q, chunks, { topK: 1 }).best?.coverage ?? null;
const all = rankNoMatch(data, { topK, minCount, rescore });
const ranked = all.filter((r) => r.kind !== "resolved");
const nowResolved = all.filter((r) => r.kind === "resolved");

console.log(`# noMatch query top-${topK} (count ≥ ${minCount}, 같은 횟수면 최근 순 — keyword 점수는 지금 위키로 다시 잰 값)\n`);
console.log("rank\tcount\tbest/기준\tmode\tquery");
console.log("---\t---\t---\t---\t---");
for (const [i, r] of ranked.entries()) {
  const bestStr = r.best != null ? `${r.best.toFixed(3)}/${thresholdFor(r.mode)}` : "—";
  const q = r.query.length > 80 ? r.query.slice(0, 77) + "..." : r.query;
  console.log(`${i + 1}\t${r.count}\t${bestStr}\t${r.mode}\t${q}`);
}

console.log(`\n# 요약`);
console.log(`- 총 noMatch query (dedup): ${Object.keys(queryCounts).length}`);
console.log(`- 총 noMatch invocation: ${Object.values(queryCounts).reduce((s, n) => s + n, 0)}`);
console.log(`- 최근 ring buffer 보존: ${queryLog.length} (max=200)`);
console.log(`- 점수 잣대: semantic = 코사인 (기준 ${SEMANTIC_THRESHOLD}) / keyword = 단어 coverage (기준 ${thresholdFor("keyword")})`);

const nearMisses = ranked.filter((r) => r.kind === "near");
if (nearMisses.length > 0) {
  console.log(`\n# 거의 매칭 (semantic ≥ ${NEAR.semantic} / keyword ≥ ${NEAR.keyword}, description/tags 보강 후보)`);
  for (const r of nearMisses) {
    console.log(`  - [${r.count}× ${r.mode} ${r.best.toFixed(3)}] ${r.query.slice(0, 100)}`);
  }
}

const totalMisses = ranked.filter((r) => r.kind === "absent");
if (totalMisses.length > 0) {
  console.log(`\n# 완전 부재 (그 미만, 신규 entry 작성 후보)`);
  for (const r of totalMisses) {
    console.log(`  - [${r.count}× ${r.mode} ${r.best.toFixed(3)}] ${r.query.slice(0, 100)}`);
  }
}

if (nowResolved.length > 0) {
  console.log(`\n# 이제 걸림 (기록 뒤에 글이 생김 — 후보 아님, --recheck 로 기록 정리)`);
  for (const r of nowResolved) {
    console.log(`  - [${r.count}× keyword 지금 ${r.best.toFixed(3)}] ${r.query.slice(0, 100)}`);
  }
}

console.log(`\n# 다음 행동`);
console.log(`1. 거의 매칭 query → 기존 entry frontmatter description/tags 보강 (cycle 1043 entry #295 YAML escape 정밀 사례 참조)`);
console.log(`2. 완전 부재 query → 신규 wiki entry 작성 (/expand-plan + /office-hours 또는 직접)`);
console.log(`3. 보강 후 --recheck → 이제 걸리는 질문은 기록에서 제거 (의미 검색 인덱스가 있으면 pnpm embed-content 먼저)`);
