/**
 * 위키 entry 의미 중복 후보 — 본문 TF-IDF 코사인 + 상호 최근접 (mutual nearest neighbor).
 *
 * 배경 (cycle 1675): lint Near-Duplicate 는 slug 토큰 Jaccard ≥ 0.8 + 같은 카테고리만 본다.
 * cycle 1662~1673 curate 가 손으로 찾아 통합한 의미 중복 8쌍은 전부 이 검사에 안 걸렸고
 * (slug 단어가 다름), 그중 3쌍은 카테고리도 달랐다. 매 curate 가 같은 탐색을 반복하던 비용을
 * lint 의 검토 대기열로 옮긴다.
 *
 * 판정: 제목×3 · description×2 · tags×2 · 소제목×2 · 본문×1 (코드 펜스 제외) 의 토큰
 * (영문 3자+ 단어, 한글 음절 bigram) 로 TF-IDF 벡터 → 카테고리 무관 상호 최근접 쌍만 남김.
 * 실측 (2026-12-14, 활성 883건): 통합된 8쌍 전부 상호 최근접 (8/8), 점수 0.28~0.41.
 * 단순 "점수 상위 K" 컷은 같은 8쌍이 전체 쌍 순위 19~599위로 흩어져 못 잡음 → 상호 최근접 필터가 핵심.
 * 상호 최근접 ≥ 0.28 은 109쌍 — 오탐이 섞인 검토 대기열이라 점수순 상위만 출력한다.
 * MIN_SCORE 0.28 = 실측 8쌍 최저값 (표본 8개 — 새 통합 사례가 더 낮으면 내릴 것).
 */

import { stripFences } from "./md-fences.mjs";

export const SEMANTIC_MIN_SCORE = 0.28;

// 거의 모든 entry 에 나오는 범용어 — idf 로도 깎이지만 제목 가중치 3 이 부풀리는 것을 막는다
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "are", "was", "use", "using",
  "llm", "agent", "agents", "pattern", "patterns", "design", "system", "systems", "strategy",
]);

const FIELD_WEIGHTS = { title: 3, description: 2, tags: 2, headings: 2, body: 1 };

/** 영문 3자+ 단어 (범용어 제외) + 한글 음절 bigram. 코드 펜스는 버린다 (예시 코드가 유사도를 지배). */
export function tokenize(text) {
  const out = [];
  // cycle 1931: ``` 정규식이라 ~~~ 펜스 코드가 유사도에 섞였다 — 공용 펜스 판정으로
  const s = stripFences(String(text ?? "")).toLowerCase();
  for (const w of s.match(/[a-z][a-z0-9]{2,}/g) || []) if (!STOP_WORDS.has(w)) out.push(w);
  for (const h of s.match(/[가-힣]{2,}/g) || []) {
    for (let i = 0; i < h.length - 1; i++) out.push(h.slice(i, i + 2));
  }
  return out;
}

/** entry → 가중 term frequency Map */
export function termFrequencies(entry) {
  const fm = entry.frontmatter ?? {};
  const body = String(entry.body ?? "");
  const fields = {
    title: fm.title,
    description: fm.description,
    tags: Array.isArray(fm.tags) ? fm.tags.join(" ") : "",
    // 코드 블록 안 "## 주석" 줄을 소제목(가중치 2)으로 세지 않는다 (cycle 1931)
    headings: (stripFences(body).match(/^#{2,3} .+$/gm) || []).join(" "),
    body,
  };
  const tf = new Map();
  for (const [field, w] of Object.entries(FIELD_WEIGHTS)) {
    for (const t of tokenize(fields[field])) tf.set(t, (tf.get(t) || 0) + w);
  }
  return tf;
}

/** 로그 TF × IDF, L2 정규화 sparse 벡터 배열 */
export function buildVectors(entries) {
  const tfs = entries.map(termFrequencies);
  const df = new Map();
  for (const tf of tfs) for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const n = entries.length;
  return tfs.map((tf) => {
    const v = new Map();
    let norm = 0;
    for (const [t, c] of tf) {
      const x = (1 + Math.log(c)) * Math.log(n / df.get(t));
      if (x <= 0) continue; // 모든 문서에 있는 토큰 (idf 0)
      v.set(t, x);
      norm += x * x;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, x] of v) v.set(t, x / norm);
    return v;
  });
}

export function cosine(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [t, x] of a) {
    const y = b.get(t);
    if (y) s += x * y;
  }
  return s;
}

/**
 * 상호 최근접 쌍 (카테고리 무관) 중 score ≥ minScore.
 *
 * excludePairs = 이미 "다른 주제" 로 판정한 쌍. 최근접 탐색 *안에서* 서로를 후보에서 뺀다 (cycle 1704).
 * 결과에서 사후 제거하면 A↔B 가 계속 서로를 최근접으로 붙잡고 있어 A·B 의 다음 이웃 (진짜 중복일 수
 * 있는 쌍) 이 영구히 대기열에 못 오른다 — 판정한 쌍마다 엔트리 2개가 검출 사각지대가 되던 결함.
 * @param {{slug: string, frontmatter: object, body: string}[]} entries — 호출측에서 archived/journal 제외
 * @param {number} [minScore]
 * @param {{a: string, b: string}[]} [excludePairs]
 * @returns {{a: string, b: string, score: number}[]} score 내림차순
 */
export function findSemanticDuplicatePairs(entries, minScore = SEMANTIC_MIN_SCORE, excludePairs = []) {
  if (entries.length < 2) return [];
  const nn = entries.map(() => ({ j: -1, score: -1 }));
  for (const [i, acc] of similarityRows(entries, excludePairs)) {
    let best = -1;
    let bestScore = -1;
    for (let j = 0; j < acc.length; j++) if (acc[j] > bestScore) { bestScore = acc[j]; best = j; }
    nn[i] = { j: best, score: bestScore };
  }
  const pairs = [];
  for (let i = 0; i < nn.length; i++) {
    const { j, score } = nn[i];
    if (j > i && nn[j].j === i && score >= minScore) {
      pairs.push({ a: entries[i].slug, b: entries[j].slug, score });
    }
  }
  return pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a));
}

/**
 * 남은 일의 양 — 아직 판정하지 않은 쌍 중 score ≥ minScore 인 것 전부 (상호 최근접 여부 무관, cycle 1724).
 *
 * 대기열 쌍 수 (findSemanticDuplicatePairs) 는 진척을 못 잰다: 엔트리당 최근접 하나만 보이므로 판정할
 * 때마다 다음 이웃이 올라와 숫자가 제자리다. 여기서 세는 값은 판정마다 줄어든다 — "다른 주제" 는 쌍 1개,
 * 통합은 보관된 엔트리가 물고 있던 쌍 전부.
 * 실측 (2026-12-15, cycle 1704 → 1723 커밋 9개 시점): 대기열 92 → 77 (끝 세 시점 76·76·77),
 * 미판정 쌍 371 → 187 · 걸린 엔트리 297 → 225 — 둘 다 매 시점 감소.
 * 오탐 포함 상한이다 (과거 판정에서 "다른 주제" 가 3할 안팎) — 0 이 목표가 아니라 기울기를 본다.
 * @param {{slug: string, frontmatter: object, body: string}[]} entries — findSemanticDuplicatePairs 와 같은 활성 목록
 * @param {number} [minScore]
 * @param {{a: string, b: string}[]} [excludePairs]
 * @returns {{pairs: number, entries: number}} 미판정 쌍 수 · 그런 쌍을 하나라도 가진 엔트리 수
 */
export function countSemanticBacklog(entries, minScore = SEMANTIC_MIN_SCORE, excludePairs = []) {
  let pairs = 0;
  const involved = new Set();
  for (const [i, acc] of similarityRows(entries, excludePairs)) {
    for (let j = i + 1; j < acc.length; j++) {
      if (acc[j] >= minScore) {
        pairs++;
        involved.add(i).add(j);
      }
    }
  }
  return { pairs, entries: involved.size };
}

/**
 * entry i 마다 [i, 다른 모든 entry 와의 코사인 배열] — 자기 자신과 excludePairs 상대는 -1.
 * 배열은 매 행 재사용하므로 다음 행으로 넘어가기 전에 읽어야 한다.
 * 역색인 누적 — 전 쌍 Map 조회 (활성 883건 6초+) 대신 term 별 posting 을 Float64Array 에 더한다.
 */
function* similarityRows(entries, excludePairs) {
  const indexOf = new Map(entries.map((e, i) => [e.slug, i]));
  const masked = entries.map(() => []); // i → 후보에서 뺄 j 목록
  for (const { a, b } of excludePairs) {
    const i = indexOf.get(a);
    const j = indexOf.get(b);
    if (i === undefined || j === undefined) continue; // archived 등으로 활성 목록에 없는 쌍
    masked[i].push(j);
    masked[j].push(i);
  }
  const vecs = buildVectors(entries);
  const postings = new Map(); // term → [docIndex[], weight[]]
  vecs.forEach((v, i) => {
    for (const [t, x] of v) {
      let p = postings.get(t);
      if (!p) postings.set(t, (p = [[], []]));
      p[0].push(i);
      p[1].push(x);
    }
  });
  const acc = new Float64Array(vecs.length);
  for (let i = 0; i < vecs.length; i++) {
    acc.fill(0);
    for (const [t, x] of vecs[i]) {
      const [docs, ws] = postings.get(t);
      for (let k = 0; k < docs.length; k++) acc[docs[k]] += x * ws[k];
    }
    acc[i] = -1; // 자기 자신 제외
    for (const j of masked[i]) acc[j] = -1;
    yield [i, acc];
  }
}

/**
 * 저장 전 후보 entry 와 가장 닮은 기존 entry 1건 (cycle 1719 — gap-pull 생성 게이트용).
 *
 * 배경: 생성 게이트는 slug 토큰 Jaccard 만 봤고 lint 검출은 본문을 봐서, 게이트를 통과한 엔트리가
 * 그대로 lint 대기열에 쌓였다. 실측 (2026-12-15, gap-pull 360건 중 나중에 중복으로 통합된 103건을
 * 생성일 순서로 재현 · 통합 대상 본문은 통합 직전 커밋으로 되돌림): slug 게이트가 잡는 것은 28건 (27%),
 * 본문 최근접 ≥ 0.28 은 83건 (81%) · ≥ 0.30 은 70건 (68%).
 * 같은 기준에서 아직 활성인 233건 중 102건 (44%) 도 걸리는데, 그중 66건은 lint 대기열의 미판정 쌍이고
 * "다른 주제" 판정 이력이 있는 것은 6건 — 실제 오차단 비율은 재지 못했다 (상한 44%).
 * 상호 최근접이 아니라 단방향 최근접이다 — 후보는 아직 목록에 없어 "상호" 를 물을 수 없다.
 * @param {{frontmatter: object, body: string}} candidate
 * @param {{slug: string, frontmatter: object, body: string}[]} entries — 호출측에서 archived/journal/reports 제외
 * @returns {{slug: string, score: number} | null}
 */
export function findNearestSemantic(candidate, entries) {
  if (entries.length === 0) return null;
  // 후보를 같은 말뭉치에 넣어 idf 를 계산 — lint 가 저장 뒤에 계산할 점수와 같은 조건
  const vecs = buildVectors([...entries, candidate]);
  const cv = vecs[entries.length];
  let best = null;
  for (let i = 0; i < entries.length; i++) {
    const score = cosine(cv, vecs[i]);
    if (!best || score > best.score) best = { slug: entries[i].slug, score };
  }
  return best;
}

/**
 * 검토 대기열 순서 — 통합될 가능성이 높은 쌍을 앞으로 (cycle 1711).
 *
 * 실측 (2026-12-15, 통합 103쌍 · distinct 판정 51쌍): 둘 다 confidence 1 인 쌍은 81% 가 통합됐고
 * (90/111), 한쪽이라도 2 이상이면 30% (13/43). 점수는 두 집단을 가르지 못해 점수순 상위 15 를
 * 검토하면 실사례 엔트리끼리의 "다른 주제" 판정에 절반 가까이를 썼다.
 * 묶음은 2개뿐 — source 조합 (gap-pull 끼리 88%, scout 끼리 69%) 은 표본이 조합당 한 자릿수인
 * 칸이 많아 순서에는 안 쓰고 describePair 로 보여주기만 한다.
 * @param {{a: string, b: string, score: number}[]} pairs — score 내림차순
 * @param {Map<string, {frontmatter: object}>} bySlug
 */
export function rankByMergeLikelihood(pairs, bySlug) {
  const bothDraft = (p) => confidenceOf(p.a, bySlug) === 1 && confidenceOf(p.b, bySlug) === 1;
  return [...pairs.filter(bothDraft), ...pairs.filter((p) => !bothDraft(p))];
}

/**
 * 쌍들을 주제 묶음으로 — 쌍 단위로만 보면 같은 주제를 여러 curate 에 걸쳐 반복 판정한다 (cycle 1713).
 *
 * 상호 최근접 쌍은 엔트리당 하나라 서로 겹치지 않는다. 그래서 "multi-agent 협업" 처럼 엔트리 6~8개가
 * 한 주제에 몰려 있으면 쌍 3~4개로 흩어져 대기열 여기저기에 뜨고, 한 쌍을 통합하면 남은 엔트리끼리
 * 새 쌍이 다시 올라온다 (cycle 1709·1712 연속 관찰). 서로 다른 쌍의 엔트리끼리 유사도가 minScore
 * 이상이면 같은 묶음으로 잇는다 (연결 요소).
 * 잇는 기준 = 대기열 진입 기준과 같은 값. 실측 (2026-12-15, 활성 820건 · 85쌍): 0.28 → 묶음 11개
 * (7·6·3·3쌍 + 2쌍 7개, 33쌍 포함), 0.30 → 4개, 0.33 → 0개. 따로 둘 임계값이 없다.
 * "다른 주제" 로 판정한 엔트리 쌍 (excludePairs) 을 거쳐서는 잇지 않는다.
 *
 * 순서: 입력 순서를 보존하되 묶음 동료를 바로 뒤로 당긴다 — 묶음은 가장 앞선 쌍의 자리에 놓이고
 * 묶음 안은 입력 순서. 통합 가능성순 입력이면 그 순서가 묶음 사이에서 유지된다.
 * @param {{a: string, b: string, score: number}[]} pairs
 * @param {{slug: string, frontmatter: object, body: string}[]} entries — 쌍을 찾은 것과 같은 활성 목록 (idf 동일)
 * @param {number} [minScore]
 * @param {{a: string, b: string}[]} [excludePairs]
 * @returns {{a: string, b: string, score: number}[][]} 묶음 배열 (쌍 1개짜리 묶음 포함)
 */
export function groupPairsByTopic(pairs, entries, minScore = SEMANTIC_MIN_SCORE, excludePairs = []) {
  if (pairs.length < 2) return pairs.map((p) => [p]);
  const vecs = buildVectors(entries);
  const indexOf = new Map(entries.map((e, i) => [e.slug, i]));
  const excluded = new Set(excludePairs.flatMap(({ a, b }) => [`${a}\n${b}`, `${b}\n${a}`]));
  const linked = (p, q) => {
    for (const x of [p.a, p.b]) {
      for (const y of [q.a, q.b]) {
        const i = indexOf.get(x);
        const j = indexOf.get(y);
        if (i === undefined || j === undefined || excluded.has(`${x}\n${y}`)) continue;
        if (cosine(vecs[i], vecs[j]) >= minScore) return true;
      }
    }
    return false;
  };
  const parent = pairs.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let p = 0; p < pairs.length; p++) {
    for (let q = p + 1; q < pairs.length; q++) {
      // 작은 인덱스를 루트로 — 루트가 곧 묶음에서 가장 앞선 쌍
      const [lo, hi] = [find(p), find(q)].sort((x, y) => x - y);
      if (lo !== hi && linked(pairs[p], pairs[q])) parent[hi] = lo;
    }
  }
  const groups = new Map(); // 루트 인덱스 → 쌍[] (Map 은 삽입순 = 가장 앞선 쌍 순)
  pairs.forEach((pair, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(pair);
  });
  return [...groups.values()];
}

// 아래 사례 하나와 상위 12묶음을 눈으로 보고 정한 값
export const TOPIC_NEIGHBORS = 8;
export const TOPIC_MIN_MEMBERS = 5;

/**
 * 주제 밀집 묶음 — 같은 주제의 초안이 여러 편 몰린 곳 (cycle 1761). 통합을 시작할 자리를 찾는 용도.
 *
 * 쌍 검사 (≥ 0.28) 는 이런 묶음을 못 본다. 실측: cycle 1761 에 한 편으로 합친 "에이전트 도구 사용" 15편은
 * 서로의 유사도 중앙값이 0.20 이고 105쌍 중 4쌍만 0.28 을 넘었다 — 대기열에는 2쌍으로만 보였다.
 * 그래서 점수 대신 이웃 관계를 쓴다: 씨앗과 서로 가까운 이웃 TOPIC_NEIGHBORS 개 안에 든 초안을 모은다.
 * 같은 시점 재현: 15편 중 6편 + 인접 주제 2편이 한 묶음으로 나왔다 (confidence 1 대상).
 * 묶음은 출발점이지 판정이 아니다 — 빠진 글은 connections 와 제목으로 마저 찾는다.
 *
 * 이웃 평균 유사도가 높은 글부터 씨앗으로 삼고, 한 글은 한 묶음에만 들어간다.
 * @param {{slug: string, frontmatter: object, body: string}[]} entries — 활성 목록
 * @param {{a: string, b: string}[]} [excludePairs] — "다른 주제" 판정 쌍
 * @returns {{score: number, slugs: string[]}[]} score = 씨앗의 이웃 평균 유사도, 내림차순
 */
export function findTopicClusters(entries, excludePairs = []) {
  const near = []; // i → 가까운 순 이웃 index
  const density = [];
  for (const [i, acc] of similarityRows(entries, excludePairs)) {
    const top = Array.from(acc, (s, j) => [s, j])
      .filter(([s]) => s > 0)
      .sort((x, y) => y[0] - x[0])
      .slice(0, TOPIC_NEIGHBORS);
    near[i] = top.map(([, j]) => j);
    density[i] = top.reduce((sum, [s]) => sum + s, 0) / TOPIC_NEIGHBORS;
  }
  const isDraft = (i) => entries[i].frontmatter?.confidence === 1;
  const seeds = entries.map((_, i) => i).filter(isDraft).sort((x, y) => density[y] - density[x]);
  const used = new Set();
  const clusters = [];
  for (const i of seeds) {
    if (used.has(i)) continue;
    const members = [i, ...near[i].filter((j) => isDraft(j) && !used.has(j) && near[j].includes(i))];
    if (members.length < TOPIC_MIN_MEMBERS) continue;
    members.forEach((m) => used.add(m));
    clusters.push({ score: density[i], slugs: members.map((m) => entries[m].slug) });
  }
  return clusters;
}

/** 쌍 수가 minPairs 에 닿을 때까지 묶음을 통째로 — 묶음 중간에서 자르지 않는다. */
export function takeWholeGroups(groups, minPairs) {
  const taken = [];
  let count = 0;
  for (const g of groups) {
    if (count >= minPairs) break;
    taken.push(g);
    count += g.length;
  }
  return taken;
}

/** 쌍의 confidence · source 요약 — 예: "c1+c3 · gap-pull+manual". 없는 값은 "?". */
export function describePair(pair, bySlug) {
  const fm = (slug) => bySlug.get(slug)?.frontmatter ?? {};
  const conf = [pair.a, pair.b].map((s) => `c${confidenceOf(s, bySlug) ?? "?"}`).join("+");
  const src = [pair.a, pair.b].map((s) => fm(s).source ?? "?").join("+");
  return `${conf} · ${src}`;
}

function confidenceOf(slug, bySlug) {
  const c = bySlug.get(slug)?.frontmatter?.confidence;
  return typeof c === "number" ? c : null;
}
