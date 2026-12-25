/**
 * 위키 entry 근사 중복 판정 — slug 의미 토큰 Jaccard.
 *
 * 배경 (cycle 1635): gap-pull 이 주제를 고를 때 기존 entry 를 전혀 보지 않아 같은 갭을 반복 충전.
 * slug 가 정확히 겹치면 `-xxxx` 랜덤 접미사를 붙여 그대로 저장 (6ofd / fagy / 2186 3건),
 * 단어 하나만 다른 변주 (`...-refinement` vs `...-refinement-pipeline`) 는 아무 검사 없이 통과.
 * 그 결과 archived 42건 중 22건이 gap-pull 중복이고, agents/ 에는 "multi-agent collaboration" 변주가
 * 10개 가까이 쌓였다.
 *
 * 판정: 카테고리 prefix 와 충돌 접미사 `-xxxx` 를 떼고, 범용어 (llm, ai, patterns, design ...) 를
 * 빼고 남은 의미 토큰 집합의 Jaccard.
 * 충돌 접미사는 마지막 4글자 토큰이 (a) 영문·숫자가 섞였거나 (b) 그 토큰을 뗀 slug 가 비교 목록에 있을
 * 때만 뗀다 (cycle 1918). 4글자 꼬리를 무조건 떼던 시절엔 지금까지 만든 4글자 꼬리 slug 44개 중
 * 진짜 충돌은 5개뿐이고 39개 (`-hnsw` `-bias` `-code` `-trap` `-loop` `-1550` ...) 는 주제어를 잃었다 —
 * `x-y-z-auth` 와 `x-y-z-cron` 이 1.0 으로 같은 주제 판정.
 * 임계값 근거 (2026-12-10 active 1089건 동일 카테고리 pair 실측):
 *   1.0 = 35쌍 — 전부 어순/범용어만 다른 같은 주제 (예: multi-llm-external-api-harness-integration-patterns
 *         vs multi-llm-external-api-integration-harness-patterns)
 *   0.8~0.9 = 15쌍 — `llm-finetuning-high-quality-dataset-refinement(-pipeline)` 처럼 꼬리 단어 1개 차이
 *   0.7 이하부터 같은 테마의 다른 하위 주제가 섞이기 시작 → 0.8 = 보수적 차단선.
 */

import { isArchived } from "./entry-status.mjs";

export const NEAR_DUP_THRESHOLD = 0.8;

// 거의 모든 slug 에 붙는 범용어 — 남겨두면 서로 다른 주제도 유사도가 부풀려짐
const STOP_WORDS = new Set([
  "llm", "ai", "agent", "agents", "pattern", "patterns", "design", "strategy", "strategies",
  "system", "systems", "and", "for", "the", "of", "with", "in", "a", "to",
]);

const COLLISION_SUFFIX_RE = /-([a-z0-9]{4})$/;
// resolveCollisionSlug 의 접미사 = Date.now().toString(36) 끝 4자. 영문·숫자가 섞이면 단어일 리 없다
const MIXED_ALNUM_RE = /^(?=.*[a-z])(?=.*[0-9])/;

/**
 * "category/topic-slug" 또는 "topic-slug" → 의미 토큰 Set
 * @param {Set<string>} [known] — 비교 목록. 꼬리를 뗀 slug 가 여기 있으면 충돌 접미사로 본다
 */
export function slugTokens(slug, known) {
  const full = String(slug ?? "");
  let topic = full.split("/").pop();
  const m = topic.match(COLLISION_SUFFIX_RE);
  if (m && (MIXED_ALNUM_RE.test(m[1]) || known?.has(full.slice(0, -m[0].length)))) {
    topic = topic.slice(0, -m[0].length);
  }
  return new Set(topic.split("-").filter((w) => w && !STOP_WORDS.has(w)));
}

export function slugSimilarity(a, b, known) {
  const A = slugTokens(a, known);
  const B = slugTokens(b, known);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * 같은 카테고리 안에서 slug 가 근사 중복인 기존 entry 를 찾는다.
 * @param {string} slug — "category/topic-slug" (저장 전 후보 — 목록 안 정확 일치도 중복)
 * @param {string[]} existingSlugs — 비교 대상 (archived 는 호출측에서 제외)
 * @returns {{slug: string, score: number} | null} 가장 유사한 1건
 */
export function findNearDuplicateSlug(slug, existingSlugs, threshold = NEAR_DUP_THRESHOLD) {
  const cat = slug.split("/")[0];
  const known = new Set(existingSlugs);
  let best = null;
  for (const other of existingSlugs) {
    // 정확 일치도 중복으로 센다 — 호출측 (generate-lesson) 의 slug 는 아직 저장 전 후보라
    // 목록 안의 같은 slug 는 "자기 자신" 이 아니라 기존 entry. 이걸 건너뛰던 탓에 정확 충돌이
    // `-xxxx` 접미사로 저장됨 (cycle 1657: 12-11~14 h7hc / li7y / w9o7).
    if (other.split("/")[0] !== cat) continue;
    const score = slugSimilarity(slug, other, known);
    if (score >= threshold && (!best || score > best.score)) best = { slug: other, score };
  }
  return best;
}

/**
 * entry 목록 전체에서 근사 중복 쌍 (같은 카테고리) 을 찾는다 — lint 용.
 * @param {string[]} slugs
 * @returns {{a: string, b: string, score: number}[]} score 내림차순
 */
export function findNearDuplicatePairs(slugs, threshold = NEAR_DUP_THRESHOLD) {
  const byCat = new Map();
  for (const s of slugs) {
    const cat = s.split("/")[0];
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat).push(s);
  }
  const known = new Set(slugs);
  const pairs = [];
  for (const list of byCat.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const score = slugSimilarity(list[i], list[j], known);
        if (score >= threshold) pairs.push({ a: list[i], b: list[j], score });
      }
    }
  }
  return pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a));
}

/**
 * 사람이 본문 비교 후 "다른 하위 주제" 로 판정한 쌍을 lint 결과에서 뺀다 (cycle 1639).
 * 0.8 경계 쌍은 slug 만으로 판정이 안 돼 매 curate 마다 같은 쌍을 다시 읽게 되는 반복 비용 차단.
 * 순서 무관 — reviewed 의 {a, b} 와 pair 의 {a, b} 가 같은 두 slug 면 제외.
 * @param {{a: string, b: string, score: number}[]} pairs
 * @param {{a: string, b: string}[]} reviewed
 */
export function excludeReviewedPairs(pairs, reviewed = []) {
  const key = (a, b) => [a, b].sort().join("\u0000");
  const skip = new Set(reviewed.map((r) => key(r.a, r.b)));
  return pairs.filter((p) => !skip.has(key(p.a, p.b)));
}

/**
 * gap-pull 주제 선정 프롬프트에 넣을 카테고리별 기존 제목 목록.
 * maxPerCategory 는 프롬프트 길이 안전판 (제목 ~60자 × 80 × 5 카테고리 ≈ 24KB).
 * 최신순으로 자르므로 초과분 (오래된 entry) 은 생성 후 slug 검사가 최후 방어선.
 * @param {{slug: string, frontmatter: {title?: string, date?: string, status?: string}}[]} entries
 * @param {string[]} categories
 */
export function formatExistingTitlesForPrompt(entries, categories, maxPerCategory = 80) {
  const sections = [];
  for (const cat of categories) {
    const list = entries
      .filter((e) => e.slug.startsWith(`${cat}/`) && !isArchived(e))
      .sort((x, y) => String(y.frontmatter?.date ?? "").localeCompare(String(x.frontmatter?.date ?? "")))
      .slice(0, maxPerCategory)
      .map((e) => `- ${e.frontmatter?.title ?? e.slug}`);
    if (list.length > 0) sections.push(`### ${cat}\n${list.join("\n")}`);
  }
  return sections.length > 0 ? sections.join("\n\n") : "(없음)";
}

/**
 * gap-pull 대체 주제 프롬프트에 넣을 "방금 중복으로 버려진 주제" 목록 (cycle 1908).
 * 제목 목록만으로는 본문이 겹치는 인접 주제를 못 막는다 — 12-16~12-23 실행 8회 중 5회가 frontend-ai 에서
 * 본문 중복 skip, 그중 3번이 같은 글(offline-first-pwa-webassembly-small-llm)에 걸렸다. 버려진 주제와
 * 겹친 기존 글을 짝으로 보여줘야 LLM 이 그 하위 주제 자체를 피한다.
 * @param {{topicText: string, duplicateOf: string}[]} rejected
 * @param {Map<string, {frontmatter?: {title?: string}}>} bySlug
 */
export function formatRejectedTopics(rejected, bySlug) {
  if (!rejected?.length) return "";
  return rejected
    .map((r) => `- "${r.topicText}" → 기존 "${bySlug.get(r.duplicateOf)?.frontmatter?.title ?? r.duplicateOf}" (${r.duplicateOf}) 와 본문이 겹쳐 버려짐`)
    .join("\n");
}
