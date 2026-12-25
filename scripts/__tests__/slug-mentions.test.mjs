import { describe, it, expect } from "vitest";
import { buildMentionIndex, linkSlugMentions, findSlugMentions } from "../lib/slug-mentions.mjs";
import { findBrokenBodyLinks } from "../lib/body-links.mjs";

const entry = (slug, fm = {}, body = "") => ({ slug, body, frontmatter: { title: slug.split("/")[1], ...fm } });
const wiki = [
  entry("agents/loop-design", { title: "루프 설계 [초안]" }),
  entry("context-engineering/drift-check", { title: "드리프트 검사" }),
  entry("agents/old-loop", { status: "archived", description: "(중복 — agents/loop-design 로 통합)" }),
  entry("agents/dead-end", { status: "archived", description: "보관" }),
  entry("journal/note-one", { title: "저널" }),
  entry("agents/pipe-title", { title: "A | B" }),
];
const index = buildMentionIndex(wiki);
const link = (body, from = "infrastructure/x") => linkSlugMentions(body, from, index);

describe("linkSlugMentions", () => {
  it("category/slug 와 slug 만 쓴 언급 모두 링크로 바꾼다 (제목의 대괄호는 뺀다)", () => {
    const r = link("앞 `agents/loop-design` 과 `drift-check` 참고");
    expect(r.text).toBe("앞 [루프 설계 초안](/wiki/agents/loop-design) 과 [드리프트 검사](/wiki/context-engineering/drift-check) 참고");
    expect(r.replaced).toBe(2);
  });
  it("표 칸 안에서 제목의 | 를 이스케이프한다", () => {
    expect(link("| `pipe-title` |").text).toBe("| [A \\| B](/wiki/agents/pipe-title) |");
  });
  it("카테고리가 틀린 언급은 slug 이름으로 실제 글을 찾는다", () => {
    expect(link("`harness-engineering/drift-check`").text).toBe("[드리프트 검사](/wiki/context-engineering/drift-check)");
  });
  it("보관 글은 통합 대상으로 따라간다", () => {
    expect(link("`agents/old-loop`").text).toBe("[루프 설계 초안](/wiki/agents/loop-design)");
  });
  it("통합 대상 없는 보관 글·없는 글은 그대로 두고 보고한다", () => {
    const r = link("`agents/dead-end` 와 `agents/never-existed`");
    expect(r.replaced).toBe(0);
    expect(r.unresolved).toEqual(["agents/dead-end", "agents/never-existed"]);
  });
  it("글이 아닌 코드·코드 블록·링크 텍스트 안·자기 자신·저널은 건드리지 않는다", () => {
    const body = "`npm-run-all` `pnpm` [`agents/loop-design`](/wiki/agents/loop-design) [보기 `drift-check` 글](/x) `note-one`\n```\n`drift-check`\n```";
    expect(link(body).text).toBe(body);
    expect(link("`loop-design`", "agents/loop-design").replaced).toBe(0);
  });
  it("~~~ 펜스·백틱 4개 펜스·목록 안 들여쓴 펜스·안 닫힌 펜스 안 언급은 코드라 바꾸지 않는다 (cycle 1928)", () => {
    for (const code of [
      "~~~bash\necho `drift-check`\n~~~\n",
      "````md\n```\nx\n```\n`drift-check`\n````\n",
      "- 목록\n  ~~~\n  `drift-check`\n  ~~~\n",
      "~~~~\n`drift-check`\n~~~\n`drift-check`\n~~~~\n",
      "```\n`drift-check`\n",
    ]) expect(link(code).text).toBe(code);
  });
  it("펜스가 닫힌 뒤 본문 언급과 인라인 ```코드``` 줄은 그대로 링크 대상이다", () => {
    expect(link("~~~\nx\n~~~\n밖 `drift-check`").text).toBe("~~~\nx\n~~~\n밖 [드리프트 검사](/wiki/context-engineering/drift-check)");
    expect(link("```a``` 와 `drift-check`").replaced).toBe(1);
  });
  it("바꾼 링크는 본문 링크 검사(브라우저 방식) 를 통과한다", () => {
    const { text } = link("`agents/old-loop` `harness-engineering/drift-check`", "infrastructure/x");
    const broken = findBrokenBodyLinks([...wiki, { slug: "infrastructure/x", body: text, frontmatter: {} }]);
    expect(broken).toEqual([]);
  });
});

describe("findSlugMentions", () => {
  it("활성·비저널 글만 센다", () => {
    const entries = [
      ...wiki,
      entry("infrastructure/a", {}, "`drift-check` `agents/dead-end`"),
      entry("infrastructure/b", { status: "archived" }, "`drift-check`"),
      entry("journal/c", {}, "`drift-check`"),
    ];
    expect(findSlugMentions(entries)).toEqual([{ slug: "infrastructure/a", count: 1, unresolved: ["agents/dead-end"] }]);
  });
});
