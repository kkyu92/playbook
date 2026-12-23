#!/usr/bin/env node
/**
 * Layer 3 (JIT Retrieval) POC Phase 1 — 검색 CLI
 *
 * 쿼리 → 임베딩 → 코사인 유사도 → Top-K
 *
 * 사용:
 *   node scripts/search.mjs "<query>" [topK=5]
 *
 * 예시:
 *   node scripts/search.mjs "Mermaid 노드 라벨 따옴표 누락"
 *   node scripts/search.mjs "프롬프트 캐싱 적용 방법" 3
 *
 * 전제:
 *   public/embeddings.json 이 존재해야 함 (먼저 npm run embed-content 실행)
 *
 * 키워드 fallback (scripts/lib/keyword-search.mjs, BM25):
 *   - --keyword 플래그, 또는
 *   - embeddings.json 없음 / 쿼리 임베딩 모델 로드 실패 (웹 필터가 HuggingFace 차단하는 PC)
 *   시 자동 전환. 출력 형식 동일, inject 헤더에 `JIT(keyword)` 로 표시.
 *
 * 설계:
 *  - 코사인 유사도 = dot product (벡터가 이미 정규화됨)
 *  - 100% in-memory brute force — 106 엔트리 × ~500 청크 수준은 ANN 불필요
 *    (vector-search-basics §6: 1000 미만 문서는 brute force 가 더 빠르고 단순)
 *  - 출력: rank · score · slug · h2_title · chunk_text 처음 200자
 */

import fs from "fs";
import path from "path";
import { routeQuery } from "./lib/query-router.mjs";
import { QUERY_PREFIX, EMBEDDING_VERSION as EXPECTED_EMBEDDING_VERSION } from "./lib/embedding-config.mjs";
import { loadEmbedder } from "./lib/embedding-model.mjs";
import { collectChunks } from "./lib/content-chunks.mjs";
import { clearResolvedQuery } from "./lib/no-match-ledger.mjs";
import { keywordSearch, DEFAULT_MIN_COVERAGE } from "./lib/keyword-search.mjs";

const INDEX_FILE = path.join(process.cwd(), "public", "embeddings.json");
const HITS_FILE = path.join(process.cwd(), "data", "search-hits.json");

/**
 * 검색 invocation 메트릭을 영구 저장.
 * 3축 측정:
 *  - engagement: 실제 검색 / 전체 invocation (라우터가 얼마나 skip 시키나)
 *  - hit rate: ≥1 매치 / 실제 검색 (wiki에 답이 있는 비율)
 *  - slug hit: 어떤 엔트리가 실제 활용되나 (무덤 진단)
 *
 * outcome: "skipped" | "no_match" | "hit"
 */
// noMatch query 분석용 ring buffer 크기 (최근 N개 보존)
const NOMATCH_RING_SIZE = 200;

// --no-record: 판정·감사용 검색 (curate 가 무덤 후보 본문을 찾는 검색 등) 은 기록하지 않는다 (cycle 1882).
// Grave Candidates 가 "hit 0" 을 조건으로 쓰므로, 후보를 검색해 보는 것만으로 후보에서 빠졌다.
const NO_RECORD = process.argv.includes("--no-record");

function recordInvocation(outcome, slugs = [], query = null, topScore = null, mode = "embedding") {
  if (NO_RECORD) return;
  // legacyQueries 는 schema v1 (totalQueries + hits dict 만 있던) 시절 누적치.
  // hit/noMatch/skip 분리 측정이 불가능했으므로 rate 분모에서 제외한다.
  const defaults = {
    legacyQueries: 0,
    totalInvocations: 0,
    skipped: 0,
    searched: 0,
    hit: 0,
    noMatch: 0,
    lastUpdated: null,
    hits: {},
    // noMatch query 텍스트 추적 (wiki grave 진단용 — cycle 1044 mid-review 박제)
    noMatchQueries: [], // ring buffer: {query, timestamp, topScore} 최근 N개
    noMatchQueryCounts: {}, // dedup count: {query: count} — top-K 분석용
    keywordSearched: 0, // searched 중 키워드 fallback 으로 처리된 수 (hit rate 해석 시 분리용)
  };
  let data = { ...defaults };
  try {
    if (fs.existsSync(HITS_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(HITS_FILE, "utf-8"));
      data = { ...defaults, ...loaded };
      // 구 schema (totalQueries + hits dict) → 신 schema 1회 마이그레이션
      if (loaded.totalQueries != null && loaded.totalInvocations == null) {
        data.legacyQueries = loaded.totalQueries;
      }
    }
  } catch (err) {
    console.warn("[search] HITS_FILE parse failed — resetting to empty (path:", HITS_FILE, "):", err);
  }
  data.totalInvocations++;
  if (outcome === "skipped") {
    data.skipped++;
  } else {
    data.searched++;
    if (mode === "keyword") data.keywordSearched++;
    if (outcome === "hit") {
      data.hit++;
      for (const slug of slugs) {
        data.hits[slug] = (data.hits[slug] || 0) + 1;
      }
      // 예전에 noMatch 였던 질문이 이제 걸리면 "빠진 주제" 기록에서 제거
      clearResolvedQuery(data, query);
    } else if (outcome === "no_match") {
      data.noMatch++;
      // noMatch query text 추적 (wiki grave 진단 — 빠진 entry topic 식별용)
      if (query) {
        data.noMatchQueries.push({
          query,
          timestamp: new Date().toISOString(),
          topScore: typeof topScore === "number" ? Number(topScore.toFixed(4)) : null,
          mode,
        });
        // ring buffer cap
        if (data.noMatchQueries.length > NOMATCH_RING_SIZE) {
          data.noMatchQueries = data.noMatchQueries.slice(-NOMATCH_RING_SIZE);
        }
        // dedup count
        data.noMatchQueryCounts[query] = (data.noMatchQueryCounts[query] || 0) + 1;
      }
    }
  }
  data.lastUpdated = new Date().toISOString();
  // 호환 필드: 외부 도구가 참조할 수 있도록 누적치 노출
  data.totalQueries = data.legacyQueries + data.totalInvocations;
  fs.mkdirSync(path.dirname(HITS_FILE), { recursive: true });
  fs.writeFileSync(HITS_FILE, JSON.stringify(data, null, 2));
}

function cosineSimilarity(a, b) {
  // 둘 다 정규화된 벡터 → dot product 가 코사인
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

function getPathPrefix(source) {
  return source === "entry" || !source ? "/wiki/" : "/";
}

async function main() {
  const query = process.argv[2];
  const topK = parseInt(process.argv[3] || "5", 10);

  const forceSearch = process.argv.includes("--force");
  const injectMode = process.argv.includes("--inject");
  const keywordMode = process.argv.includes("--keyword");

  if (!query) {
    console.error('Usage: node scripts/search.mjs "<query>" [topK=5] [--force] [--inject] [--keyword] [--no-record]');
    console.error("  --inject: 에이전트 컨텍스트 주입용 — 청크 본문만 출력 (verbose 없음)");
    console.error("  --no-record: data/search-hits.json 에 남기지 않음 — 무덤 후보 판정 등 감사용 검색");
    process.exit(1);
  }

  // 쿼리 라우터 — Phase 2c
  const route = routeQuery(query);
  if (!route.shouldSearch && !forceSearch && !injectMode) {
    recordInvocation("skipped");
    console.log(`🚫 검색 스킵 (reason: ${route.reason}, confidence: ${route.confidence})`);
    console.log("   --force 플래그로 강제 검색 가능");
    process.exit(0);
  }
  if (!injectMode && route.shouldSearch) {
    console.log(`🔍 라우터: 검색 실행 (reason: ${route.reason}, confidence: ${route.confidence})`);
  }

  if (keywordMode) {
    return runKeyword(query, topK, injectMode, "--keyword");
  }
  if (!fs.existsSync(INDEX_FILE)) {
    return runKeyword(query, topK, injectMode, `index 없음 (${path.relative(process.cwd(), INDEX_FILE)})`);
  }

  if (!injectMode) {
    console.log(`🔍 Query: "${query}"`);
    console.log("📦 Loading index + model...");
  }

  const index = JSON.parse(fs.readFileSync(INDEX_FILE, "utf-8"));
  // E5 prefix 버전 검증 — 불일치 = stale index (pnpm embed-content 재실행 필요)
  if (index.embedding_version !== EXPECTED_EMBEDDING_VERSION) {
    console.error(`❌ Embedding version mismatch:`);
    console.error(`   index:    ${index.embedding_version ?? "(none — pre-prefix build)"}`);
    console.error(`   expected: ${EXPECTED_EMBEDDING_VERSION}`);
    console.error(`   Fix: pnpm embed-content`);
    process.exit(1);
  }
  if (!injectMode) {
    console.log(`   Index: ${index.chunks.length} chunks, ${index.dim}d, model=${index.model}`);
  }

  let extractor;
  try {
    extractor = await loadEmbedder(index.model);
  } catch (err) {
    return runKeyword(query, topK, injectMode, `모델 로드 실패: ${err?.message ?? err}`);
  }

  // 쿼리 임베딩 — "query: " prefix = E5 모델 명세 요건
  const queryOutput = await extractor(QUERY_PREFIX + query, { pooling: "mean", normalize: true });
  const queryVec = Array.from(queryOutput.data);

  // 모든 청크와 코사인 유사도 계산
  const start = Date.now();
  const scored = index.chunks.map((chunk) => ({
    ...chunk,
    score: cosineSimilarity(queryVec, chunk.vector),
  }));
  scored.sort((a, b) => b.score - a.score);
  const elapsed = Date.now() - start;

  // E5 prefix 적용 후 벡터 공간 정렬 → genuine match 분리도 개선
  // 실측 (cycle 1136 박제): 한국어+영어 mix 환경에서 genuine match 0.83-0.90 범위.
  // 0.87→0.85 patch — 의미상 hit이 0.85 부근 미달하는 사례 다수 (noMatch 70% 중 다수 = E5 절대값 한계).
  // false positive 위험 < blind spot 비용 (cycle 1133/1135/1136 evidence).
  const SCORE_THRESHOLD = 0.85;
  const top = scored.filter((c) => c.score >= SCORE_THRESHOLD).slice(0, topK);

  // 히트 카운트 기록 (unique slugs만)
  const hitSlugs = [...new Set(top.map((r) => r.slug))];
  // noMatch 시 query + topScore 추가 박제 (wiki grave 진단용)
  const topScore = scored[0]?.score ?? null;
  recordInvocation(
    hitSlugs.length > 0 ? "hit" : "no_match",
    hitSlugs,
    query,
    topScore
  );

  printResults(top, {
    injectMode,
    topK,
    jitLabel: "JIT",
    elapsed,
    noMatchInject: `threshold=${SCORE_THRESHOLD}, best=${scored[0]?.score.toFixed(4)}`,
    noMatchVerbose: `threshold=${SCORE_THRESHOLD}, best score=${scored[0]?.score.toFixed(4)}`,
    header: `threshold=${SCORE_THRESHOLD}`,
  });
}

function runKeyword(query, topK, injectMode, reason) {
  if (!injectMode) {
    console.log(`🔤 키워드 (BM25) 검색 — ${reason}`);
    console.log(`🔍 Query: "${query}"`);
  } else if (reason !== "--keyword") {
    // inject 출력은 컨텍스트로 들어가므로 전환 사유는 stderr 로만
    console.error(`[search] keyword fallback: ${reason}`);
  }
  const start = Date.now();
  const { chunks } = collectChunks();
  const { results: top, best } = keywordSearch(query, chunks, { topK });
  const elapsed = Date.now() - start;

  const hitSlugs = [...new Set(top.map((r) => r.slug))];
  recordInvocation(hitSlugs.length > 0 ? "hit" : "no_match", hitSlugs, query, best?.coverage ?? null, "keyword");

  const bestStr = best ? `best coverage=${best.coverage.toFixed(2)}` : "best=none";
  printResults(top, {
    injectMode,
    topK,
    jitLabel: "JIT(keyword)",
    elapsed,
    noMatchInject: `min_coverage=${DEFAULT_MIN_COVERAGE}, ${bestStr}`,
    noMatchVerbose: `min_coverage=${DEFAULT_MIN_COVERAGE}, ${bestStr}`,
    header: `min_coverage=${DEFAULT_MIN_COVERAGE}`,
  });
}

function printResults(top, { injectMode, topK, jitLabel, elapsed, noMatchInject, noMatchVerbose, header }) {
  if (injectMode) {
    if (top.length === 0) {
      console.log(`<!-- ${jitLabel}: no match (${noMatchInject}) -->`);
      return;
    }
    // 에이전트 컨텍스트 주입 모드: 청크 본문만 구조화 출력
    // 중복 slug 제거 — 같은 엔트리의 여러 청크는 하나로 합침
    const bySlug = new Map();
    for (const r of top) {
      if (!bySlug.has(r.slug)) bySlug.set(r.slug, []);
      bySlug.get(r.slug).push(r);
    }
    console.log(`<!-- ${jitLabel}: ${bySlug.size} entries, ${top.length} chunks, ${elapsed}ms -->`);
    for (const [slug, chunks] of bySlug) {
      const first = chunks[0];
      const pathPrefix = getPathPrefix(first.source);
      console.log(`\n## ${first.title} (${pathPrefix}${slug})\n`);
      for (const c of chunks) {
        console.log(`### ${c.h2_title}\n`);
        console.log(c.chunk_text);
        console.log("");
      }
    }
    return;
  }
  // 사람용 verbose 모드
  if (top.length === 0) {
    console.log(`\n🚫 No match (${noMatchVerbose} — wiki에 관련 entry 없음)\n`);
    return;
  }
  console.log(`\n⚡ Top ${topK} (검색 ${elapsed}ms, ${header})\n`);
  for (let i = 0; i < top.length; i++) {
    const r = top[i];
    const preview = r.chunk_text.replace(/\n+/g, " ").slice(0, 200);
    const sourceTag = r.source ? `[${r.source}]` : "";
    const pathPrefix = getPathPrefix(r.source);
    const extra = r.coverage != null ? `  coverage=${r.coverage.toFixed(2)}` : "";
    console.log(`#${i + 1}  score=${r.score.toFixed(4)}${extra}  ${sourceTag}`);
    console.log(`     ${r.title}`);
    console.log(`     ${pathPrefix}${r.slug} § ${r.h2_title}`);
    console.log(`     ${preview}${r.chunk_text.length > 200 ? "…" : ""}`);
    console.log("");
  }
}

main().catch((err) => {
  console.error("❌ Search failed:", err);
  process.exit(1);
});
