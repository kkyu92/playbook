import { describe, it, expect, vi } from "vitest";
import { parseAtomFeed, feedCoverage, fetchGeekNews } from "../lib/rss-fetch.mjs";

// 실 피드 (news.hada.io/rss/news, 2026-12-14) 는 속성을 작은따옴표로 씀.
// 큰따옴표만 잡던 정규식 때문에 scout 이슈·entry 의 원문 링크가 전부 빈 값이었음 (cycle 1659).
const singleQuoteFeed = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom'>
<link rel='alternate' type='text/html' href='https://news.hada.io' />
<entry>
  <title><![CDATA[새 서버에서 가장 먼저 할 일]]></title>
  <link rel='alternate' type='text/html' href='https://news.hada.io/topic?id=38945&amp;utm_source=geeknews&amp;utm_medium=rss' />
  <published>2026-12-14T09:30:02+09:00</published>
  <content type='html' xml:lang='ko'><![CDATA[<div><p>본문</p></div>]]></content>
</entry>
</feed>`;

describe("parseAtomFeed", () => {
  it("작은따옴표 href 에서 링크 추출 + &amp; 디코드", () => {
    const [e] = parseAtomFeed(singleQuoteFeed);
    expect(e.title).toBe("새 서버에서 가장 먼저 할 일");
    expect(e.link).toBe("https://news.hada.io/topic?id=38945&utm_source=geeknews&utm_medium=rss");
    expect(e.description).toBe("본문");
  });

  it("큰따옴표 href 도 계속 지원", () => {
    const xml = `<entry><title>T</title><link href="https://a.b/c?x=1&amp;y=2"/></entry>`;
    expect(parseAtomFeed(xml)[0].link).toBe("https://a.b/c?x=1&y=2");
  });

  it("feed 레벨 link 가 아닌 entry 안 link 를 씀", () => {
    expect(parseAtomFeed(singleQuoteFeed)[0].link).not.toBe("https://news.hada.io");
  });

  // 2026-12-26 실제 피드 (Ruby 4.1 / Coinbase 기사) 그대로. 요약에 `&amp;nil` 이 남고,
  // 인라인 태그 자리에 공백이 들어가 "공식 발표 로 확인함" 처럼 띄어쓰기가 깨졌다 (cycle 1926).
  it("본문 HTML 엔티티를 디코드한다 — 태그를 먼저 벗기므로 코드 속 &lt;div&gt; 는 글자로 남는다", () => {
    const xml = `<entry><title><![CDATA[Ruby 4.1에서 달라진 점]]></title>
      <content type='html'><![CDATA[<ul><li><code>&amp;nil</code>로 블록을 거부 &quot;가능&quot; &#39;x&#39; &#x2F; <code>&lt;div&gt;</code></li></ul>]]></content></entry>`;
    expect(parseAtomFeed(xml)[0].description).toBe(`&nil로 블록을 거부 "가능" 'x' / <div>`);
  });

  it("인라인 태그는 공백 없이, 블록 태그는 공백으로 벗긴다", () => {
    const xml = `<entry><title>T</title><content type='html'><![CDATA[<div><ul><li>Coinbase가 <strong>공식 발표</strong>로 확인함</li><li>둘째<br>줄</li></ul><p>문단</p></div>]]></content></entry>`;
    expect(parseAtomFeed(xml)[0].description).toBe("Coinbase가 공식 발표로 확인함 둘째 줄 문단");
  });

  it("CDATA 아닌 제목의 엔티티도 디코드", () => {
    const xml = `<entry><title>A &amp; B &lt;C&gt;</title></entry>`;
    expect(parseAtomFeed(xml)[0].title).toBe("A & B <C>");
  });
});

// 2026-12-23 06:00 KST 직전 실제 피드의 published 20개 (cycle 1873). 피드는 페이지 넘김이 없어 항상 최신 20개 — 약 13시간치.
const realPublished = [
  "2026-12-23T03:31:55+09:00", "2026-12-23T02:43:29+09:00", "2026-12-23T02:40:29+09:00", "2026-12-23T02:37:29+09:00",
  "2026-12-23T01:36:36+09:00", "2026-12-23T01:33:36+09:00", "2026-12-22T23:31:14+09:00", "2026-12-22T22:49:54+09:00",
  "2026-12-22T22:31:56+09:00", "2026-12-22T22:02:09+09:00", "2026-12-22T20:38:08+09:00", "2026-12-22T20:35:08+09:00",
  "2026-12-22T19:55:35+09:00", "2026-12-22T19:30:58+09:00", "2026-12-22T18:37:11+09:00", "2026-12-22T18:34:11+09:00",
  "2026-12-22T16:51:44+09:00", "2026-12-22T16:31:08+09:00", "2026-12-22T15:33:25+09:00", "2026-12-22T14:29:57+09:00",
];
const realArticles = realPublished.map((published, i) => ({ title: `기사 ${i}`, link: "", published, description: "" }));
const at = (iso) => new Date(iso).getTime();

describe("feedCoverage", () => {
  it("실제 피드: 06:00 KST 하루 1회 실행이면 직전 24시간 중 약 15.5시간치만 보고, 놓친 기사를 추정한다", () => {
    const c = feedCoverage(realArticles, { now: at("2026-12-23T06:00:00+09:00"), intervalHours: 24 });
    expect(c.spanHours).toBeCloseTo(15.5, 1);
    expect(c.ratio).toBeLessThan(0.7);
    // 15.5시간에 20건 → 남은 8.5시간에 약 11건
    expect(c.estimatedMissed).toBeGreaterThanOrEqual(10);
    expect(c.estimatedMissed).toBeLessThanOrEqual(12);
  });

  it("실행 간격이 피드 범위 안이면 놓친 기사 0", () => {
    const c = feedCoverage(realArticles, { now: at("2026-12-23T06:00:00+09:00"), intervalHours: 8 });
    expect(c.ratio).toBe(1);
    expect(c.estimatedMissed).toBe(0);
  });

  it("가장 오래된 기사가 배열 끝이 아니어도 최소값을 쓴다", () => {
    const shuffled = [...realArticles].reverse();
    const c = feedCoverage(shuffled, { now: at("2026-12-23T06:00:00+09:00"), intervalHours: 24 });
    expect(c.spanHours).toBeCloseTo(15.5, 1);
  });

  it("published 가 하나도 없으면 측정 불가 (null) — 0건으로 꾸미지 않는다", () => {
    const c = feedCoverage([{ title: "x", published: "" }], { now: Date.now(), intervalHours: 24 });
    expect(c).toBeNull();
  });
});

// cycle 1973: 200 으로 HTML 을 주면 0건 파싱 → 스카우트가 "기사 없음" 성공으로 끝났고 대체 피드도 시도 안 했다.
describe("fetchGeekNews", () => {
  const atom = `<feed xmlns='http://www.w3.org/2005/Atom'><entry><title>a</title></entry></feed>`;
  const html = `<!DOCTYPE html><html><body>Service Unavailable</body></html>`;
  const resp = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => body });
  const quiet = () => vi.spyOn(console, "warn").mockImplementation(() => {});

  it("정상 Atom 이면 기본 피드만 쓴다", async () => {
    const f = vi.fn(async () => resp(200, atom));
    expect(await fetchGeekNews(f)).toBe(atom);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("기본 피드가 200 HTML 이면 대체 피드로 간다", async () => {
    quiet();
    const f = vi.fn().mockResolvedValueOnce(resp(200, html)).mockResolvedValueOnce(resp(200, atom));
    expect(await fetchGeekNews(f)).toBe(atom);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("두 피드 모두 Atom 아니면 throw", async () => {
    quiet();
    const f = vi.fn(async () => resp(200, html));
    await expect(fetchGeekNews(f)).rejects.toThrow(/Atom 아님/);
  });
  it("기본 네트워크 오류 + 대체 503 이면 throw", async () => {
    quiet();
    const f = vi.fn().mockRejectedValueOnce(new Error("ECONNRESET")).mockResolvedValueOnce(resp(503, ""));
    await expect(fetchGeekNews(f)).rejects.toThrow(/ECONNRESET.*503/);
  });
});

describe("parseAtomFeed entry 속성", () => {
  it("<entry xml:lang> 도 잡는다", () => {
    const xml = `<feed><entry xml:lang='ko'><title>t</title><link href='https://x'/></entry></feed>`;
    expect(parseAtomFeed(xml)).toHaveLength(1);
  });
});
