import { describe, it, expect } from "vitest";
import { extractInternalHrefs, resolveHref, findBrokenBodyLinks, applyBodyLinkFixes } from "../lib/body-links.mjs";

const entry = (slug, body) => ({ slug, body, frontmatter: {} });
const wiki = [
  entry("context-engineering/drift", ""),
  entry("harness-engineering/saturation", ""),
  entry("agents/phase", ""),
];

describe("resolveHref — 브라우저가 실제로 푸는 경로", () => {
  it("category/slug 상대 링크는 현재 카테고리 아래로 한 번 더 들어간다", () => {
    expect(resolveHref("context-engineering/a", "context-engineering/drift")).toBe("/wiki/context-engineering/context-engineering/drift");
  });
  it("./slug 는 같은 카테고리로 풀린다", () => {
    expect(resolveHref("infrastructure/a", "./drift")).toBe("/wiki/infrastructure/drift");
  });
});

describe("extractInternalHrefs", () => {
  it("외부 링크·앵커·코드 블록 안 링크는 뺀다", () => {
    const body = "[a](https://x.com) [b](#h) [c](/wiki/x/y) `[d](z)`\n```\n[e](q)\n```\n<a href=\"./w\">w</a>";
    expect(extractInternalHrefs(body)).toEqual(["/wiki/x/y", "./w"]);
  });
});

describe("findBrokenBodyLinks", () => {
  it("화면에서 404 인 링크를 잡고 고칠 절대 경로를 낸다", () => {
    const entries = [
      ...wiki,
      entry("context-engineering/a", [
        "[ok](/wiki/context-engineering/drift)",
        "[ok2](./drift)",
        "[dup-cat](context-engineering/drift#sec)",
        "[other-cat](./saturation)",
        "[mdx](phase.mdx)",
        "[gone](./nothing-here)",
        "[app](/projects/moneyball)",
        "[index](/wiki)",
      ].join("\n")),
    ];
    const broken = findBrokenBodyLinks(entries);
    expect(broken.map((b) => [b.href, b.fix])).toEqual([
      ["context-engineering/drift#sec", "/wiki/context-engineering/drift#sec"],
      ["./saturation", "/wiki/harness-engineering/saturation"],
      ["phase.mdx", "/wiki/agents/phase"],
      ["./nothing-here", null],
    ]);
  });

  it("journal 은 append-only 라 검사하지 않는다", () => {
    expect(findBrokenBodyLinks([...wiki, entry("journal/j1", "[x](./nope)")])).toEqual([]);
  });
});

describe("applyBodyLinkFixes", () => {
  it("마크다운·href 링크를 바꾸고 코드 블록 안은 그대로 둔다", () => {
    const raw = "[a](./saturation) <a href=\"./saturation\">b</a>\n```\n[a](./saturation)\n```\n";
    const { text, replaced } = applyBodyLinkFixes(raw, [{ href: "./saturation", fix: "/wiki/harness-engineering/saturation" }]);
    expect(replaced).toBe(2);
    expect(text).toBe("[a](/wiki/harness-engineering/saturation) <a href=\"/wiki/harness-engineering/saturation\">b</a>\n```\n[a](./saturation)\n```\n");
  });
});
