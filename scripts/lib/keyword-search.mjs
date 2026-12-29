/**
 * 키워드 (BM25) 검색 — 임베딩 검색 불가 환경의 fallback.
 *
 * 언제 쓰이나: public/embeddings.json 이 없거나 (gitignore 산출물), 쿼리 임베딩용
 * Xenova 모델을 받을 수 없는 환경 (예: 웹 필터가 HuggingFace 차단) 에서 search.mjs 가
 * 자동 전환. 인덱스 파일 없이 매 호출마다 content-chunks 로 청크를 만들고 메모리에서 채점
 * (~7k 청크 기준 수백 ms).
 *
 * 토크나이저:
 *  - 영문/숫자: 단어 단위 (소문자, 2자 이상. `_`·`-`·`.` 는 구분자)
 *  - 한글: 음절 bigram — 형태소 분석기 없이 조사 붙은 어형 ("드리프트를" ↔ "드리프트") 매치
 *
 * 매치 판정: score > 0 이고 단어 단위 coverage ≥ minCoverage. BM25 절대 점수는 코퍼스·쿼리 길이에
 * 따라 스케일이 달라 고정 threshold 로 쓰지 않음.
 *
 * 단어 단위 coverage (cycle 1663): 쿼리 단어마다 첫 term 과 term 절반 이상이 청크에 있어야 "맞은
 * 단어" (wordMatched). coverage = 맞은 단어의 idf 합 / 전체 단어 idf 합.
 * 예전엔 bigram 개수 비율이라 긴 한글 단어 하나 ("애니메이션" = bigram 4개) 가 coverage 를 혼자
 * 채우고, 흔한 조각 ("프트" df 1394, "이션" df 1294) 만 겹쳐도 주제 단어가 맞은 것으로 쳤다 →
 * 위키에 없는 "스위프트 UI 애니메이션 성능" 이 무관 청크로 hit. idf 가중이라 "전략"·"성능" 같은
 * 흔한 단어가 빠지는 건 적게, 드문 주제어가 빠지는 건 크게 깎인다.
 */

const HANGUL_RE = /[가-힣]/;
// 밑줄은 하이픈처럼 단어 구분자 (cycle 2004) — 예전엔 `_` 를 글자로 쳐서 "skill_evolution"·"plan_n_processed"·
// "raw_source" 쿼리가 term 1개가 됐고, 문서 대부분은 skill-evolution (56편 vs 1편) 처럼 하이픈·공백이라 0건이었다.
// 반대로 문서의 MAX_TOKENS 는 "max tokens" 쿼리로 못 찾았다. 벤치 (재현 20/23·오탐 2/30) 는 그대로.
const WORD_RE = /[\p{L}\p{N}]+/gu;

// 영문 불용어 — 쿼리 coverage 를 희석하는 기능어만
const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "into", "that", "this", "are", "was", "how", "what", "why", "when",
]);

// 0.45 = cycle 1663 측정 (재현 질문 15 / 위키에 없는 주제 30): 0.45 → 재현 15/15·오탐 4/30,
// 0.5 → 14/15·3/30. 이미 있는 solution 을 놓치는 비용이 더 커서 재현율 쪽. (이전 개수 비율 지표는
// 0.5 에서 14/15·5/30, 0.4 에서 오탐 24/30 으로 급변 — 경계가 불안정했다.)
// 0.5 = cycle 1791 재측정 (붙은 bigram 판정 적용 후, scripts/bench-keyword-search.mjs — 재현 20 / 위키에 없는
// 주제 30): 0.45 → 17/20·9/30, 0.5 → 17/20·7/30, 0.55 → 15/20·6/30, 0.6 → 15/20·3/30. 재현율이 안 깎이는
// 데까지만 올림. 남은 오탐은 흔한 단어 ("수명"·"연장"·"계획") 만 맞은 경우라 임계값으로는 재현율과 맞바꿈.
// 0.6 = cycle 1899 재측정 (솔루션·회고 제목을 파일명 → H1 로 바꾸고 파일명을 heading term 에 추가한 뒤):
// 0.5 → 17/20·7/30, 0.55 → 17/20·6/30, 0.6 → 17/20·2/30, 0.65 → 15/20·2/30. 같은 규칙 (재현율이 안 깎이는
// 데까지) 으로 한 칸 더 올라감 — 제목 신호가 늘어 진짜 주제 청크의 coverage 가 오른 만큼.
// cycle 2003 stemEn 추가 후 재측정 (영문 어형 질문 3개 추가, 재현 23): 0.55 → 20/23·7/30, 0.6 → 20/23·2/30,
// 0.65 → 18/23·2/30 — 같은 규칙으로 0.6 유지. 한국어 20개의 결과는 stemEn 전과 같음 (17/20·2/30).
export const DEFAULT_MIN_COVERAGE = 0.6;
const BM25_K1 = 1.2;

/**
 * 영문 어형 정규화 (cycle 2003) — 문서·쿼리 양쪽에 같은 함수를 써서 복수형·-ing·-ed 가 원형과 같은 term 이
 * 되게 한다. 예전엔 "heredocs EOF" (문서는 heredoc)·"Mermaid rendering errors"·"OAuth tokens rotated" 가
 * 0건이었다 — 영문 단어는 term 1개라 어형 하나만 달라도 그 단어가 통째로 안 맞은 것으로 쳐져 coverage 가 깎였다.
 * 형태소 사전 없이 끝 몇 글자만 본다. 뜻이 다른 두 단어가 같은 stem 이 되는 경우 ("news" → "new") 는
 * 감수 — 둘 다 같은 방향으로 접히니 놓치는 건 없고, 흔한 단어라 idf 가 낮다.
 * 순수 영문 소문자만 — "v4"·"gpt-4o" 조각·"ss"/"us"/"is" 로 끝나는 단어 (class·status·analysis) 는 그대로.
 */
const ED_BASE = new Set(["embed", "shred", "hundred", "bed", "red", "shed"]);

export function stemEn(w) {
  if (!/^[a-z]+$/.test(w) || w.length <= 3) return w;
  let s = w;
  if (s.endsWith("ies") && s.length > 4) s = s.slice(0, -3) + "y";
  else if (/(sses|xes|ches|shes|zes)$/.test(s)) s = s.slice(0, -2); // boxes·matches·fixes → box·match·fix
  else if (s.endsWith("s") && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1);
  let suffixed = false;
  for (const suf of ["ing", "ed"]) {
    // 원형이 ed 로 끝나는 단어 (need·speed·embed) 는 자르지 않는다 — embed 가 emb, embedding 이 embed 로 갈라진다
    if (suf === "ed" && (s.endsWith("eed") || ED_BASE.has(s))) continue;
    if (s.endsWith(suf) && s.length - suf.length >= 3) {
      s = s.slice(0, -suf.length);
      suffixed = true;
      break;
    }
  }
  // skipped → skipp → skip, running → runn → run (l·s·z 겹자음은 원형에도 있음: falling → fall)
  if (suffixed && /([b-df-hj-km-np-rtv-y])\1$/.test(s)) s = s.slice(0, -1);
  // 끝 e 제거: rotate·rotated·rotating → rotat, cache·caching → cach (4글자 이하는 그대로 — wine → win 이 win 과 섞임)
  if (s.endsWith("e") && s.length >= 5) s = s.slice(0, -1);
  return s;
}
const BM25_B = 0.75;
// 제목·H2 는 섹션 주제 시그널 — 임베딩 쪽 buildEmbeddingText 가 제목/H2 를 본문 앞에 붙이는 것과 같은 의도
const HEADING_WEIGHT = 3;

/**
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text, opts) {
  return tokenizeWords(text, opts).flat();
}

/**
 * 단어 (한글/비한글 run) 별 term 묶음. 한글 run 은 음절 bigram 여러 개, 영문 단어는 term 1개.
 * 문서 쪽 (headUnigram: true) 은 여러 음절 한글 run 의 첫 음절도 term 으로 추가 — 쿼리의 한 글자
 * 단어 ("웹", "앱", "봇") 는 bigram 을 만들 수 없어 term 이 음절 하나뿐인데, 문서에서 같은 음절은
 * 조사·합성어로 붙어 ("웹에서", "웹훅") bigram 으로만 존재 → 영영 매치 불가였다 (cycle 1688).
 * 쿼리 쪽엔 추가하지 않으므로 여러 음절 쿼리 단어의 term·coverage 판정은 그대로.
 * @param {string} text
 * @param {{ headUnigram?: boolean }} [opts]
 * @returns {string[][]}
 */
export function tokenizeWords(text, { headUnigram = false } = {}) {
  const out = [];
  const words = (text || "").normalize("NFKC").toLowerCase().match(WORD_RE) || [];
  for (const w of words) {
    if (HANGUL_RE.test(w)) {
      // 한글 run 과 비한글 run 분리 (예: "mdx렌더" → "mdx", "렌더")
      for (const run of w.match(/[가-힣]+|[^가-힣]+/g)) {
        if (HANGUL_RE.test(run)) {
          if (run.length === 1) out.push([run]);
          else {
            const grams = headUnigram ? [run[0]] : [];
            for (let i = 0; i + 1 < run.length; i++) grams.push(run.slice(i, i + 2));
            out.push(grams);
          }
        } else if (run.length >= 2 && !STOPWORDS.has(run)) {
          out.push([stemEn(run)]);
        }
      }
    } else if (w.length >= 2 && !STOPWORDS.has(w)) {
      out.push([stemEn(w)]);
    }
  }
  return out;
}

// 단어가 "맞았다" = 첫 term (한글 어간 시작 bigram) 이 있고, term 의 절반 (내림, 최소 1) 이상이 있음.
// 뒤쪽 bigram 은 조사·어미 ("제한과", "누락되는", "드리프트를") 라 빠져도 되지만, 첫 bigram 이
// 빠지면 다른 단어의 꼬리만 겹친 것 ("스위프트" 의 "프트" ↔ "프롬프트").
//
// 맞은 bigram 은 붙어 있어야 한다 (cycle 1791): 단어 앞쪽 음절이 문서 텍스트에 이어진 문자열로 있어야
// 맞은 것. bigram 을 청크 안 아무 데서나 세면 "오프사이드" 의 "오프"·"이드" 가 "트레이드오프" 한 단어에서
// 따로 잡혀 맞은 단어가 됐다 (위키에 없는 주제 30개 중 10개 오탐). 요구 길이는 예전 판정과 같다:
// bigram 절반 (내림, 최소 1) + 1 음절 — "드리프트를" → "드리프", "누락되는" → "누락".
const wordMatched = (terms, has, text) => {
  if (!has(terms[0])) return false;
  const need = Math.max(1, Math.floor(terms.length / 2));
  if (terms.length > 1 && text !== undefined) {
    const prefix = terms[0] + terms.slice(1, need).map((t) => t[1]).join("");
    return text.includes(prefix);
  }
  const hit = terms.reduce((a, t) => a + (has(t) ? 1 : 0), 0);
  return hit >= need;
};

// 코드 펜스 여는 줄의 언어 태그 (```mermaid, ~~~ts) — 내용이 아니라 표기라 term 에서 뺀다.
// 청크 6710 중 636 이 ```mermaid 를 품어 "mermaid" df 를 부풀리고, 다이어그램만 있는 무관 청크를
// "Mermaid 렌더 에러" 검색 상위로 올렸다 (cycle 1688 실측). 다이어그램 본문 (노드 라벨) 은 유지.
const FENCE_INFO_RE = /^([ \t]*(?:`{3,}|~{3,}))[^\n`]*$/gm;

// 파일명 (slug 마지막 조각, 날짜 접두 제거) — 영문 주제어 ("notify-workers-heredoc-eof-gap") 를 담는다.
// 제목이 한국어라 이 단어들은 파일명에만 있는 경우가 많다 (cycle 1899: 솔루션 제목을 파일명 → H1 로 바꾸자
// "notify-workers heredoc EOF 누락" 재현이 빠짐). 제목과 같은 heading 가중치.
const slugName = (slug) => (slug || "").split("/").pop().replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/-/g, " ");

function termFreq(chunk) {
  const tf = new Map();
  const add = (tokens, weight) => {
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + weight);
  };
  const docOpts = { headUnigram: true };
  const name = slugName(chunk.slug);
  add(tokenize(`${chunk.title || ""} ${name} ${chunk.h2_title || ""}`, docOpts), HEADING_WEIGHT);
  const body = tokenize((chunk.chunk_text || "").replace(FENCE_INFO_RE, "$1"), docOpts);
  add(body, 1);
  const text = `${chunk.title || ""} ${name} ${chunk.h2_title || ""} ${chunk.chunk_text || ""}`.normalize("NFKC").toLowerCase();
  return { tf, len: body.length, text };
}

/**
 * @param {string} query
 * @param {Array<{title:string,h2_title:string,chunk_text:string}>} chunks
 * @param {{ topK?: number, minCoverage?: number }} [opts]
 * @returns {{ results: Array<object>, best: { score: number, coverage: number } | null }}
 */
export function keywordSearch(query, chunks, { topK = 5, minCoverage = DEFAULT_MIN_COVERAGE } = {}) {
  const qWords = [...new Map(tokenizeWords(query).map((ts) => [ts.join(" "), ts])).values()];
  const qTerms = [...new Set(qWords.flat())];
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
  // 단어 가중치 = 그 단어 term 들의 평균 idf
  const wordWeight = qWords.map((ts) => ts.reduce((a, t) => a + idf.get(t), 0) / ts.length);
  const totalWeight = wordWeight.reduce((a, w) => a + w, 0);

  const scored = [];
  for (let i = 0; i < N; i++) {
    const { tf, len, text } = docs[i];
    let score = 0;
    for (const t of qTerms) {
      const f = tf.get(t);
      if (!f) continue;
      score += (idf.get(t) * f * (BM25_K1 + 1)) / (f + BM25_K1 * (1 - BM25_B + (BM25_B * len) / avgLen));
    }
    if (score <= 0) continue;
    let covered = 0;
    qWords.forEach((ts, w) => {
      if (wordMatched(ts, (t) => tf.has(t), text)) covered += wordWeight[w];
    });
    scored.push({ ...chunks[i], score, coverage: totalWeight > 0 ? covered / totalWeight : 0 });
  }
  scored.sort((a, b) => b.score - a.score);

  // best = 통과 기준(coverage)에 가장 가까운 청크. BM25 1등 청크의 coverage 를 쓰면 다른 청크가 더 높아도
  // 낮게 기록돼 noMatch 보고서가 "거의 매칭" 을 "완전 부재" 로 분류한다 (cycle 1867: 0.33 기록, 실제 최고 0.47).
  let top = null;
  for (const c of scored) if (!top || c.coverage > top.coverage) top = c;
  const best = top ? { score: top.score, coverage: top.coverage } : null;
  const results = scored.filter((c) => c.coverage >= minCoverage).slice(0, topK);
  return { results, best };
}
