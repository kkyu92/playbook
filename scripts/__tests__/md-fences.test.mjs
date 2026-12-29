import { describe, it, expect } from "vitest";
import { splitFences, stripFences, mapProse, extractFencedBlocks, mapFencedBlocks } from "../lib/md-fences.mjs";
import { extractInternalHrefs, applyBodyLinkFixes } from "../lib/body-links.mjs";
import { findUnsourcedIdentifiers } from "../lib/unsourced-identifiers.mjs";
import { stripYearAnchorCliche } from "../lib/year-anchor-cliche.mjs";

// cycle 1929: ``` 정규식 한 줄로 코드 블록을 거르던 lib 들이 ~~~ 펜스를 본문으로 취급했다.
const TILDE = "앞 문단\n\n~~~md\n코드 안 [예시](context-engineering/foo) CVE-2021-44228 2026년 현재, 값\n~~~\n\n뒤 문단\n";
const INDENTED = "앞\n\n  ~~~~\n  [b](./bar)\n  ~~~\n  ~~~~\n뒤 [c](./baz)\n";

describe("md-fences", () => {
  it("~~~ 펜스와 ``` 펜스를 모두 코드 조각으로 나눈다", () => {
    const segs = splitFences("a\n```js\nx\n```\nb\n~~~\ny\n~~~\nc\n");
    expect(segs.filter((_, i) => i % 2 === 1)).toEqual(["```js\nx\n```\n", "~~~\ny\n~~~\n"]);
  });
  it("닫는 펜스는 같은 문자·여는 길이 이상이어야 한다 (짧은 ~~~ 는 안 닫음)", () => {
    expect(stripFences(INDENTED)).not.toContain("./bar");
    expect(stripFences(INDENTED)).toContain("./baz");
  });
  it("```a``` 같은 인라인 코드 줄은 펜스가 아니다", () => {
    expect(splitFences("```a``` 설명\n본문\n")).toHaveLength(1);
  });
  it("안 닫힌 펜스는 끝까지 코드", () => {
    expect(mapProse("x\n~~~\ny\n", (s) => s.toUpperCase())).toBe("X\n~~~\ny\n");
  });
});

describe("~~~ 펜스 안은 소비 lib 가 건드리지 않는다", () => {
  it("body-links: 코드 안 링크를 검사·수정하지 않는다", () => {
    expect(extractInternalHrefs(TILDE)).toEqual([]);
    const { text, replaced } = applyBodyLinkFixes(TILDE, [{ href: "context-engineering/foo", fix: "/wiki/x/foo" }]);
    expect(replaced).toBe(0);
    expect(text).toBe(TILDE);
  });
  it("unsourced-identifiers: 코드 안 CVE 는 예시 데이터라 제외", () => {
    expect(findUnsourcedIdentifiers({ body: TILDE }, "")).toEqual([]);
  });
  it("year-anchor-cliche: 코드 안 문구는 바꾸지 않는다", () => {
    expect(stripYearAnchorCliche(TILDE)).toEqual({ fixed: TILDE, count: 0 });
    expect(stripYearAnchorCliche("2026년 현재, 값\n`2026년 현재, x`").fixed).toBe("최근 값\n`2026년 현재, x`");
  });
});

describe("extractFencedBlocks / mapFencedBlocks (cycle 1932)", () => {
  const BODY = "a\n```mermaid\ngraph TD\n```\n\n~~~md\n```mermaid\nNOT\n```\n~~~\n\n  ~~~mermaid title\n  graph LR\n  ~~~\n```py\nx=1\n";

  it("``` 와 ~~~ 블록을 화면과 같은 규칙으로 뽑는다 — ~~~ 안 ``` 예시는 블록 아님, 안 닫힌 블록은 끝까지", () => {
    expect(extractFencedBlocks(BODY).map((b) => [b.lang, b.line, b.code, b.closeLine])).toEqual([
      ["mermaid", 2, "graph TD", "```"],
      ["md", 6, "```mermaid\nNOT\n```", "~~~"],
      ["mermaid", 12, "graph LR", "  ~~~"],
      ["py", 15, "x=1", null],
    ]);
  });

  it("고른 블록만 바꾸고 나머지는 원문 그대로", () => {
    const out = mapFencedBlocks(BODY, (b) => (b.lang === "py" ? "```py\nx = 2\n" : null));
    expect(out).toBe(BODY.replace("x=1\n", "x = 2\n"));
  });
});

// cycle 1939: 인용문 안 코드 블록(`> ```js`) 을 본문으로 취급했다 — 코드 안이 링크 치환·검사 대상
describe("인용문 안 코드 블록", () => {
  const QUOTED = "앞\n\n> ```md\n> 코드 안 [예시](./foo)\n> ```\n\n뒤 [c](./baz)\n";
  it("인용 표시를 뗀 코드로 추출한다", () => {
    expect(extractFencedBlocks(QUOTED)).toMatchObject([{ lang: "md", code: "코드 안 [예시](./foo)", prefix: "> " }]);
    expect(extractInternalHrefs(QUOTED)).toEqual(["./baz"]);
  });
  it("인용문이 끝나면 닫는 펜스가 없어도 코드 블록이 끝난다", () => {
    const body = "> ```\n> x\n\n본문 [b](./bar)\n";
    expect(stripFences(body)).toContain("./bar");
    expect(extractFencedBlocks(body)).toMatchObject([{ code: "x", closeLine: null }]);
  });
  it("중첩 인용 깊이를 지킨다", () => {
    expect(extractFencedBlocks(">> ~~~\n>> y\n>> ~~~\n")).toMatchObject([{ code: "y", prefix: ">> " }]);
  });
});

describe("CRLF 본문 (cycle 1994)", () => {
  it("여는 펜스 정규식이 \\r 에서 끊겨 죽지 않고, 코드에서 \\r 을 뗀다", () => {
    const body = "앞\r\n\r\n```python title=\"a\"\r\nx = 1\r\ny = 2\r\n```\r\n\r\n> ~~~mermaid\r\n> graph TD\r\n> ~~~\r\n";
    expect(extractFencedBlocks(body)).toMatchObject([
      { lang: "python", code: "x = 1\ny = 2", eol: "\r\n", openLine: '```python title="a"', closeLine: "```" },
      { lang: "mermaid", code: "graph TD", eol: "\r\n", prefix: "> " },
    ]);
  });
  it("LF 본문의 eol 은 \\n", () => {
    expect(extractFencedBlocks("```js\na\n```\n")).toMatchObject([{ code: "a", eol: "\n" }]);
  });
});
