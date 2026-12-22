/**
 * RSS fetch + Atom feed parse helper.
 * 기존 scout-geeknews.mjs / curate-geeknews.mjs 의 공통 로직 추출.
 */

const FEED_URL = "https://news.hada.io/rss/news";
const FALLBACK_FEED_URL = "http://feeds.feedburner.com/geeknews-feed";

export async function fetchGeekNews() {
  let res;
  try {
    res = await fetch(FEED_URL, {
      redirect: "follow",
      headers: { "User-Agent": "playbook-bot/1.0" },
    });
  } catch (err) {
    console.warn(`⚠️ Primary feed network error: ${err.message}, trying fallback`);
  }

  if (!res || !res.ok) {
    const fallbackRes = await fetch(FALLBACK_FEED_URL, {
      headers: { "User-Agent": "playbook-bot/1.0" },
    });
    if (!fallbackRes.ok) throw new Error(`Feed fetch failed: ${fallbackRes.status}`);
    return fallbackRes.text();
  }
  return res.text();
}

export function parseAtomFeed(xml) {
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const title =
      entry.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]
        ?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/, "$1")
        .trim() || "";
    // 실 피드는 href='...' (작은따옴표). 큰따옴표만 잡으면 링크가 전부 빈 값 (cycle 1659)
    const link = (entry.match(/<link[^>]*href=(["'])([^"']+)\1/)?.[2] || "").replace(/&amp;/g, "&");
    const published = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim() || "";
    const content = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1]
      ?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/, "$1")
      .trim() || "";
    const description = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);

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
