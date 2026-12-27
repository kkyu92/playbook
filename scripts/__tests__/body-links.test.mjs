import { describe, it, expect } from "vitest";
import { extractInternalHrefs, resolveHref, findBrokenBodyLinks, applyBodyLinkFixes, findBrokenDocLinks } from "../lib/body-links.mjs";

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

import { headingTexts, findBrokenBodyAnchors } from "../lib/body-links.mjs";

describe("headingTexts — 화면 목차가 id 를 붙이는 h2·h3 (cycle 1941)", () => {
  it("h1·h4 는 빼고, 코드 블록 안 제목도 뺀다", () => {
    expect(headingTexts("# 큰 제목\n## 둘\n### 셋\n#### 넷\n```\n## 코드\n```")).toEqual(["둘", "셋"]);
  });
  it("MDX 는 들여쓴 코드 블록이 없어 4칸 들여쓴 제목도 제목이다", () => {
    expect(headingTexts("    ## 들여쓴 제목")).toEqual(["들여쓴 제목"]);
  });
  it("인용문·목록 안 제목, 닫는 #, 여러 줄 밑줄 제목을 실제 파서처럼 잡는다", () => {
    expect(headingTexts("> ## 인용\n- ## 목록\n## 닫음 ##\n\n첫 줄\n둘째 줄\n---\n")).toEqual(["인용", "목록", "닫음", "첫 줄\n둘째 줄"]);
  });
  it("목록 항목 다음 --- 는 구분선이지 제목이 아니다", () => {
    expect(headingTexts("- 항목\n---\n")).toEqual([]);
  });
  it("링크·코드·이미지 표기를 벗긴 글자", () => {
    expect(headingTexts("## [링크](/x) 와 `코드` ![img](a.png)")).toEqual(["링크 와 코드"]);
  });
});

describe("findBrokenBodyAnchors", () => {
  const target = entry("context-engineering/drift", "## 차원 재정의 trigger\n## self-hosted runner\n#### 깊은 제목");
  it("제목 id 와 맞는 앵커는 통과", () => {
    const src = entry("agents/a", "## 위\n[위로](#위) [다른 글](/wiki/context-engineering/drift#차원-재정의-trigger) [인코딩](/wiki/context-engineering/drift#%EC%B0%A8%EC%9B%90-%EC%9E%AC%EC%A0%95%EC%9D%98-trigger)");
    expect(findBrokenBodyAnchors([target, src])).toEqual([]);
  });
  it("없는 제목·GitHub 식 하이픈·h4 앵커를 잡는다", () => {
    const src = entry("agents/a", "[없음](#없는-제목) [gh](/wiki/context-engineering/drift#self-hosted-runner) [h4](/wiki/context-engineering/drift#깊은-제목)");
    const r = findBrokenBodyAnchors([target, src]);
    expect(r.map((b) => b.anchor)).toEqual(["없는-제목", "self-hosted-runner", "깊은-제목"]);
    expect(r[1].near).toBe("selfhosted-runner");
  });
  it("대상 글이 없는 링크·외부 링크·journal 은 이 검사 몫이 아니다", () => {
    const src = entry("agents/a", "[x](/wiki/no/such#a) [y](https://x.com/#a) `[z](#q)`");
    const j = entry("journal/2026-01-01", "[없음](#없는-제목)");
    expect(findBrokenBodyAnchors([target, src, j])).toEqual([]);
  });
});

describe("findBrokenDocLinks — 위키 밖 문서의 /wiki/ 링크 (cycle 1958)", () => {
  const slugs = ["context-engineering/drift", "harness-engineering/saturation"];
  it("없는 글을 가리키는 /wiki/ 링크를 잡는다 (커맨드 문서의 존재한 적 없는 저널)", () => {
    const docs = [{ path: ".claude/commands/x.md", body: "[J 003](/wiki/harness-engineering/harness-journal-003-trap) 출처" }];
    expect(findBrokenDocLinks(docs, slugs)).toEqual([
      { path: ".claude/commands/x.md", href: "/wiki/harness-engineering/harness-journal-003-trap", fix: null },
    ]);
  });
  it("있는 글·앵커·위키 목록은 통과, 카테고리만 틀린 링크는 고칠 경로를 낸다", () => {
    const docs = [{ path: "docs/a.md", body: "[a](/wiki/context-engineering/drift#h) [b](/wiki) [c](/wiki/agents/saturation)" }];
    expect(findBrokenDocLinks(docs, slugs)).toEqual([
      { path: "docs/a.md", href: "/wiki/agents/saturation", fix: "/wiki/harness-engineering/saturation" },
    ]);
  });
  it("상대 링크·코드 블록·인라인 코드 안 링크는 보지 않는다 (파일 기준 경로라 화면 경로가 아님)", () => {
    const docs = [{ path: "docs/b.md", body: "[r](../solutions/x.md) `[i](/wiki/no/such)`\n```\n[f](/wiki/no/such)\n```" }];
    expect(findBrokenDocLinks(docs, slugs)).toEqual([]);
  });
});
