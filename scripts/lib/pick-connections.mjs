/**
 * 새 글의 제목으로 관련 글을 골라 connections 후보를 만든다 (auto-connections.mjs 의 선택 로직).
 * 키워드 (BM25) 검색을 쓴다 — auto-ingest 러너에는 embeddings.json 이 없고, 로컬도 없을 수 있다.
 */
import { keywordSearch } from "./keyword-search.mjs";

// 검색 (DEFAULT_MIN_COVERAGE 0.45) 보다 낮다: 저널 제목은 길고 사건 고유어 (PR 번호, 파일명) 가 많아
// 관련 글도 coverage 가 낮게 나온다. 저널 7편을 눈으로 대조 (cycle 1754) — 0.3 위는 같은 사건·같은
// 주제, 0.2 대부터 낱말만 겹친 글이 섞인다. 표본이 작으니 무관한 연결이 보이면 다시 잴 것.
export const CONNECTION_MIN_COVERAGE = 0.3;

// 주간 리포트는 그 주 저널 제목을 그대로 나열해 coverage 가 항상 1 — 관련 글이 아니라 목차다
const EXCLUDED_CATEGORIES = new Set(["reports"]);

/** 저널 제목의 일련번호 머리말은 모든 저널과 겹쳐서 질의에서 뺀다. */
export const connectionQuery = (title) =>
  String(title ?? "").replace(/^Playbook Journal \d+\s*[—-]\s*/, "").trim();

/**
 * @param {{ title: string, selfSlug: string, chunks: Array<object>, existing?: string[], topK?: number }} args
 *   chunks = collectChunks().chunks — slug 는 이미 `category/name` 형식
 * @returns {Array<{ slug: string, coverage: number }>} 새로 추가할 연결 (관련도 순)
 */
export function pickConnections({ title, selfSlug, chunks, existing = [], topK = 8 }) {
  const skip = new Set([selfSlug, ...existing]);
  const candidates = chunks.filter(
    (c) => c.source === "entry" && !EXCLUDED_CATEGORIES.has(c.category) && !skip.has(c.slug),
  );
  const { results } = keywordSearch(connectionQuery(title), candidates, {
    topK: Infinity,
    minCoverage: CONNECTION_MIN_COVERAGE,
  });
  const picked = new Map();
  for (const r of results) {
    if (picked.size >= topK) break;
    if (!picked.has(r.slug)) picked.set(r.slug, { slug: r.slug, coverage: r.coverage });
  }
  return [...picked.values()];
}
