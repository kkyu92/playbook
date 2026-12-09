/**
 * 키워드 (BM25) 검색 — 임베딩 검색 불가 환경의 fallback.
 *
 * 언제 쓰이나: public/embeddings.json 이 없거나 (gitignore 산출물), 쿼리 임베딩용
 * Xenova 모델을 받을 수 없는 환경 (예: 웹 필터가 HuggingFace 차단) 에서 search.mjs 가
 * 자동 전환. 인덱스 파일 없이 매 호출마다 content-chunks 로 청크를 만들고 메모리에서 채점
 * (~7k 청크 기준 수백 ms).
 *
 * 토크나이저:
 *  - 영문/숫자: 단어 단위 (소문자, 2자 이상)
 *  - 한글: 음절 bigram — 형태소 분석기 없이 조사 붙은 어형 ("드리프트를" ↔ "드리프트") 매치
 *
 * 매치 판정: score > 0 이고 쿼리 고유 term 중 청크에 등장한 비율 (coverage) ≥ minCoverage.
 * BM25 절대 점수는 코퍼스·쿼리 길이에 따라 스케일이 달라 고정 threshold 로 쓰지 않음.
 */

const HANGUL_RE = /[가-힣]/;
const WORD_RE = /[\p{L}\p{N}_]+/gu;

// 영문 불용어 — 쿼리 coverage 를 희석하는 기능어만
const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "into", "that", "this", "are", "was", "how", "what", "why", "when",
]);

export const DEFAULT_MIN_COVERAGE = 0.5;
const BM25_K1 = 1.2;
const BM25_B = 0.75;
// 제목·H2 는 섹션 주제 시그널 — 임베딩 쪽 buildEmbeddingText 가 제목/H2 를 본문 앞에 붙이는 것과 같은 의도
const HEADING_WEIGHT = 3;

/**
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  const out = [];
  const words = (text || "").normalize("NFKC").toLowerCase().match(WORD_RE) || [];
  for (const w of words) {
    if (HANGUL_RE.test(w)) {
      // 한글 run 과 비한글 run 분리 (예: "mdx렌더" → "mdx", "렌더")
      for (const run of w.match(/[가-힣]+|[^가-힣]+/g)) {
        if (HANGUL_RE.test(run)) {
          if (run.length === 1) out.push(run);
          for (let i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2));
        } else if (run.length >= 2 && !STOPWORDS.has(run)) {
          out.push(run);
        }
      }
    } else if (w.length >= 2 && !STOPWORDS.has(w)) {
      out.push(w);
    }
  }
  return out;
}

function termFreq(chunk) {
  const tf = new Map();
  const add = (tokens, weight) => {
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + weight);
  };
  add(tokenize(`${chunk.title || ""} ${chunk.h2_title || ""}`), HEADING_WEIGHT);
  const body = tokenize(chunk.chunk_text);
  add(body, 1);
  return { tf, len: body.length };
}

/**
 * @param {string} query
 * @param {Array<{title:string,h2_title:string,chunk_text:string}>} chunks
 * @param {{ topK?: number, minCoverage?: number }} [opts]
 * @returns {{ results: Array<object>, best: { score: number, coverage: number } | null }}
 */
export function keywordSearch(query, chunks, { topK = 5, minCoverage = DEFAULT_MIN_COVERAGE } = {}) {
  const qTerms = [...new Set(tokenize(query))];
  if (qTerms.length === 0 || chunks.length === 0) return { results: [], best: null };

  const docs = chunks.map(termFreq);
  const avgLen = docs.reduce((a, d) => a + d.len, 0) / docs.length || 1;
  const N = docs.length;
  const idf = new Map();
  for (const t of qTerms) {
    let df = 0;
    for (const d of docs) if (d.tf.has(t)) df++;
    idf.set(t, Math.log(1 + (N - df + 0.5) / (df + 0.5)));
  }

  const scored = [];
  for (let i = 0; i < N; i++) {
    const { tf, len } = docs[i];
    let score = 0;
    let matched = 0;
    for (const t of qTerms) {
      const f = tf.get(t);
      if (!f) continue;
      matched++;
      score += (idf.get(t) * f * (BM25_K1 + 1)) / (f + BM25_K1 * (1 - BM25_B + (BM25_B * len) / avgLen));
    }
    if (score > 0) scored.push({ ...chunks[i], score, coverage: matched / qTerms.length });
  }
  scored.sort((a, b) => b.score - a.score);

  const best = scored[0] ? { score: scored[0].score, coverage: scored[0].coverage } : null;
  const results = scored.filter((c) => c.coverage >= minCoverage).slice(0, topK);
  return { results, best };
}
