/**
 * RSS fetch + Atom feed parse helper.
 * 기존 scout-geeknews.mjs / curate-geeknews.mjs 의 공통 로직 추출.
 */

const FEED_URL = "https://news.hada.io/rss/news";
const FALLBACK_FEED_URL = "http://feeds.feedburner.com/geeknews-feed";

const HEADERS = { "User-Agent": "playbook-bot/1.0" };

// Atom 본문인지. 200 으로 점검·차단 HTML 을 주면 파싱 0건이 "기사 없음" 성공으로 끝났다 (cycle 1973).
export function looksLikeAtom(text) {
  return /<feed\b/.test(text) && /<entry\b/.test(text);
}

/**
 * @param {typeof fetch} [fetchImpl] 테스트용
 * @returns {Promise<string>} Atom XML. 두 피드 모두 실패하거나 Atom 이 아니면 throw
 */
export async function fetchGeekNews(fetchImpl = fetch) {
  let primaryProblem;
  try {
    const res = await fetchImpl(FEED_URL, { redirect: "follow", headers: HEADERS });
    if (res.ok) {
      const text = await res.text();
      if (looksLikeAtom(text)) return text;
      primaryProblem = `HTTP ${res.status} 인데 Atom 아님 (${text.slice(0, 80).replace(/\s+/g, " ")})`;
    } else {
      primaryProblem = `HTTP ${res.status}`;
    }
  } catch (err) {
    primaryProblem = `network error: ${err.message}`;
  }
  console.warn(`⚠️ Primary feed ${primaryProblem}, trying fallback`);

  const fallbackRes = await fetchImpl(FALLBACK_FEED_URL, { headers: HEADERS });
  if (!fallbackRes.ok) throw new Error(`Feed fetch failed: primary ${primaryProblem} / fallback HTTP ${fallbackRes.status}`);
  const text = await fallbackRes.text();
  if (!looksLikeAtom(text)) throw new Error(`Feed fetch failed: primary ${primaryProblem} / fallback 응답이 Atom 아님`);
  return text;
}

// 이름 있는 엔티티는 피드에 실제로 나오는 것만. &amp; 를 마지막에 풀어야 &amp;lt; 가 < 로 두 번 풀리지 않는다.
const NAMED_ENTITIES = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => safeCodePoint(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => safeCodePoint(Number(d), m))
    .replace(/&(lt|gt|quot|apos|nbsp);/g, (_, n) => NAMED_ENTITIES[n])
    .replace(/&amp;/g, "&");
}
function safeCodePoint(n, fallback) {
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : fallback;
}

// 요소 안 텍스트. CDATA 면 그대로, 아니면 XML 이스케이프를 한 번 푼다.
function elementText(raw) {
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return cdata ? cdata[1].trim() : decodeEntities(raw).trim();
}

// 블록 태그는 공백, 인라인 태그(strong·code·a 등)는 빈 문자열로 — 모두 공백으로 바꾸면
// "<strong>공식 발표</strong>로" 가 "공식 발표 로" 가 된다 (cycle 1926). 엔티티는 태그를 벗긴 뒤에 풀어야
// 코드 예제의 &lt;div&gt; 가 태그로 오인돼 지워지지 않는다.
const BLOCK_TAG = /<\/?(?:p|div|li|ul|ol|br|hr|h[1-6]|blockquote|pre|table|tr|td|th|section|article)\b[^>]*>/gi;
export function htmlToText(html) {
  return decodeEntities(html.replace(BLOCK_TAG, " ").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

export function parseAtomFeed(xml) {
  const entries = [];
  // <entry xml:lang=...> 처럼 속성이 붙어도 잡는다 — 정확히 <entry> 만 잡으면 0건이 된다
  const entryRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const titleRaw = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1];
    const title = titleRaw ? elementText(titleRaw) : "";
    // 실 피드는 href='...' (작은따옴표). 큰따옴표만 잡으면 링크가 전부 빈 값 (cycle 1659)
    const link = decodeEntities(entry.match(/<link[^>]*href=(["'])([^"']+)\1/)?.[2] || "");
    const published = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim() || "";
    const contentRaw = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1];
    const description = contentRaw ? htmlToText(elementText(contentRaw)).slice(0, 500) : "";

    if (title) entries.push({ title, link, published, description });
  }
  return entries;
}

/**
 * 피드가 직전 실행 이후 구간을 얼마나 덮는지 (cycle 1873).
 *
 * GeekNews 피드는 페이지 넘김이 없어 항상 최신 20개만 준다 (?page= / ?limit= 무시, HTML 목록도 2쪽부터 비어 있음).
 * 2026-12 실측 20개 ≈ 13~16시간치인데 스카우트는 하루 1회라, 나머지 시간대 기사는 평가 없이 지나가고
 * 실행은 매번 success 로 끝났다. 실행마다 이 값을 찍어 놓친 규모를 드러낸다.
 *
 * @param {{published: string}[]} articles
 * @param {{now: number, intervalHours: number}} opts intervalHours = 실행 간격 (dispatch 주기와 같아야 함)
 * @returns {{spanHours: number, ratio: number, estimatedMissed: number} | null} published 를 하나도 못 읽으면 null
 */
export function feedCoverage(articles, { now, intervalHours }) {
  const times = articles.map((a) => Date.parse(a.published)).filter((t) => Number.isFinite(t));
  if (times.length === 0) return null;
  const spanHours = Math.max((now - Math.min(...times)) / 3_600_000, 1e-6);
  if (spanHours >= intervalHours) return { spanHours, ratio: 1, estimatedMissed: 0 };
  const perHour = times.length / spanHours;
  return {
    spanHours,
    ratio: spanHours / intervalHours,
    estimatedMissed: Math.round(perHour * (intervalHours - spanHours)),
  };
}
