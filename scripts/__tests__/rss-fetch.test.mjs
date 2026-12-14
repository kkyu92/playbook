import { describe, it, expect } from "vitest";
import { parseAtomFeed } from "../lib/rss-fetch.mjs";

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
});
