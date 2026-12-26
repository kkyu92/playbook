import { describe, it, expect } from "vitest";
import {
  addBacklinksWithCap,
  inferCategoryFromText,
  resolveEntryCategory,
  normalizeSlug,
  slugifyTitle,
  applyMermaidAutoFix,
  resolveCollisionSlug,
} from "../generate-lesson.mjs";
import { MAX_CONNECTIONS } from "../lib/bidirectional-sync.mjs";

function node(slug, connections = [], date = "2026-01-01") {
  return {
    slug,
    original: { slug, frontmatter: { connections: [...connections], date } },
    newConnections: [...connections],
  };
}

describe("addBacklinksWithCap — 역방향 링크 + cap 축출", () => {
  it("대상에 신규 slug 역링크 추가, 중복 추가 X", () => {
    const map = new Map([["a/x", node("a/x", ["a/y"])], ["a/y", node("a/y", ["a/x"])]]);
    const newEntry = { slug: "a/new", frontmatter: { connections: ["a/x", "a/x", "a/missing"] } };
    const evictions = addBacklinksWithCap(map, newEntry);
    expect(evictions).toEqual([]);
    expect(map.get("a/x").newConnections).toEqual(["a/y", "a/new"]);
  });

  it("cap 초과 시 가장 오래된 연결을 축출하고 상대편 역링크도 제거", () => {
    const full = Array.from({ length: MAX_CONNECTIONS }, (_, i) => `b/n${String(i).padStart(2, "0")}`);
    const entries = [node("b/target", full)];
    full.forEach((s, i) => {
      // n03 만 가장 오래됨 — 나머지는 최신
      entries.push(node(s, ["b/target"], i === 3 ? "2025-01-01" : "2026-06-01"));
    });
    const map = new Map(entries.map((e) => [e.slug, e]));
    const evictions = addBacklinksWithCap(map, { slug: "b/new", frontmatter: { connections: ["b/target"] } });

    expect(evictions).toEqual([{ from: "b/target", evicted: "b/n03" }]);
    const target = map.get("b/target").newConnections;
    expect(target).toHaveLength(MAX_CONNECTIONS);
    expect(target).toContain("b/new");
    expect(target).not.toContain("b/n03");
    expect(map.get("b/n03").newConnections).not.toContain("b/target");
  });

  it("신규 entry 는 축출 대상에서 보호", () => {
    const full = Array.from({ length: MAX_CONNECTIONS }, (_, i) => `c/n${i}`);
    const entries = [node("c/target", full), ...full.map((s) => node(s, ["c/target"], "2026-06-01"))];
    const map = new Map(entries.map((e) => [e.slug, e]));
    addBacklinksWithCap(map, { slug: "c/new", frontmatter: { connections: ["c/target"] } });
    expect(map.get("c/target").newConnections).toContain("c/new");
  });

  // cycle 1920: 병합·통합으로 이미 cap 을 넘은 entry 가 8편 (16~22개). 예전 while 루프는 역링크 1개에
  // 15개까지 한꺼번에 깎아 사람이 합친 연결 4~7개를 지웠다
  it("이미 cap 을 넘은 대상은 역링크 1개에 기존 연결 1개만 밀려남", () => {
    const over = Array.from({ length: MAX_CONNECTIONS + 4 }, (_, i) => `d/n${String(i).padStart(2, "0")}`);
    const entries = [node("d/target", over), ...over.map((s) => node(s, ["d/target"], "2026-06-01"))];
    const map = new Map(entries.map((e) => [e.slug, e]));
    const evictions = addBacklinksWithCap(map, { slug: "d/new", frontmatter: { connections: ["d/target"] } });
    expect(evictions).toHaveLength(1);
    expect(map.get("d/target").newConnections).toHaveLength(MAX_CONNECTIONS + 4);
    expect(map.get("d/target").newConnections).toContain("d/new");
  });
});

describe("inferCategoryFromText — 짧은 영문 키워드는 단어 단위", () => {
  it("storage 의 'rag' 부분 문자열로 data-engineering 에 끌려가지 않음", () => {
    expect(inferCategoryFromText("object storage 캐싱 전략")).toBe("infrastructure");
  });

  it("decision 의 'ci' 부분 문자열 무시", () => {
    expect(inferCategoryFromText("architecture decision record")).toBe("harness-engineering");
  });

  it("단어로 쓴 RAG / CI 는 매칭", () => {
    expect(inferCategoryFromText("RAG 검색 품질")).toBe("data-engineering");
    expect(inferCategoryFromText("CI 캐시 최적화")).toBe("infrastructure");
  });

  it("긴 영문 키워드는 변형도 매칭 (agents, prompting)", () => {
    expect(inferCategoryFromText("multi agents tool routing")).toBe("agents");
    expect(inferCategoryFromText("prompting 기법")).toBe("prompt-engineering");
  });

  it("매칭 없으면 harness-engineering", () => {
    expect(inferCategoryFromText("무관한 문장")).toBe("harness-engineering");
  });
});

describe("normalizeSlug / slugifyTitle", () => {
  it("대문자·특수문자·중복 대시 정리", () => {
    expect(normalizeSlug("--Foo__Bar--baz!!-")).toBe("foobar-baz");
  });

  it("60자 자른 뒤 끝 대시 제거", () => {
    const s = normalizeSlug(`${"a".repeat(59)}-bcd`);
    expect(s).toBe("a".repeat(59));
  });

  it("undefined → 빈 문자열", () => {
    expect(normalizeSlug(undefined)).toBe("");
  });

  it("한글만 있는 제목 → untitled", () => {
    expect(slugifyTitle("에이전트 설계")).toBe("untitled");
    expect(slugifyTitle("MCP 서버 Design")).toBe("mcp-design");
  });
});

describe("applyMermaidAutoFix — 치환 문자열 특수 패턴 무해화", () => {
  it("블록 안 $' / $& 가 본문을 복제·오염시키지 않음", () => {
    const body = "앞\n```mermaid\ngraph TD\n  A[cost $' and $& (x)] --> B\n```\n뒤 꼬리";
    const r = applyMermaidAutoFix(body);
    expect(r.autoFixed).toBe(true);
    expect(r.body).toContain(`A["cost $' and $& (x)"]`);
    expect(r.body.match(/뒤 꼬리/g)).toHaveLength(1);
    expect(r.body.startsWith("앞\n```mermaid")).toBe(true);
  });

  it("~~~mermaid 도 고치고, ~~~ 안의 ```mermaid 예시는 건드리지 않는다 (cycle 1932)", () => {
    const example = "~~~md\n```mermaid\ngraph TD\n  A[x (y)] --> B\n```\n~~~\n";
    const body = "앞\n\n" + example + "\n~~~mermaid\ngraph TD\n  C[p (q)] --> D\n~~~\n뒤";
    const r = applyMermaidAutoFix(body);
    expect(r.autoFixed).toBe(true);
    expect(r.body).toContain(example);
    expect(r.body).toContain('~~~mermaid\ngraph TD\n  C["p (q)"] --> D\n~~~\n뒤');
  });

  it("목록 들여쓰기·인용 표시를 코드 줄마다 되돌린다 (cycle 1939)", () => {
    const list = applyMermaidAutoFix("- 단계\n\n  ```mermaid\n  graph TD\n  A[x (y)] --> B\n  ```\n\n끝\n");
    expect(list.body).toBe('- 단계\n\n  ```mermaid\n  graph TD\n  A["x (y)"] --> B\n  ```\n\n끝\n');
    const quote = applyMermaidAutoFix("> ```mermaid\n> graph TD\n> A[x (y)] --> B\n> ```\n");
    expect(quote.autoFixed).toBe(true);
    expect(quote.body).toBe('> ```mermaid\n> graph TD\n> A["x (y)"] --> B\n> ```\n');
  });

  it("수정할 것 없으면 원문 그대로", () => {
    const body = "```mermaid\ngraph TD\n  A --> B\n```";
    const r = applyMermaidAutoFix(body);
    expect(r.autoFixed).toBe(false);
    expect(r.body).toBe(body);
  });
});

describe("resolveCollisionSlug — manifest 와 디스크 둘 다 확인", () => {
  it("manifest 에 없어도 디스크에 파일 있으면 접미사", () => {
    const out = resolveCollisionSlug("foo", "agents", [], () => true);
    expect(out).toMatch(/^foo-[a-z0-9]{1,4}$/);
  });
  it("manifest 에 있으면 접미사", () => {
    const out = resolveCollisionSlug("foo", "agents", ["agents/foo"], () => false);
    expect(out).not.toBe("foo");
  });
  it("충돌 없으면 그대로", () => {
    expect(resolveCollisionSlug("foo", "agents", ["agents/bar"], () => false)).toBe("foo");
  });
});

// cycle 1842: scout 이 Gemini 의 category 를 그대로 넘겨 "리포팅" 주제 글이 reports/(주간 리포트 폴더)에 저장됨.
describe("resolveEntryCategory — 지식 카테고리만 통과", () => {
  it("지식 카테고리는 그대로", () => {
    expect(resolveEntryCategory("evaluation", "아무 주제")).toBe("evaluation");
  });
  it("reports 는 주제로 추론 (reports 가 나오지 않음)", () => {
    const cat = resolveEntryCategory("reports", "LLM 평가 벤치마크 보고서 자동화");
    expect(cat).not.toBe("reports");
    expect(cat).toBe("evaluation");
  });
  it("빈 값·모르는 값도 추론", () => {
    expect(resolveEntryCategory(undefined, "프롬프트 설계")).toBe("prompt-engineering");
    expect(resolveEntryCategory("nope", "프롬프트 설계")).toBe("prompt-engineering");
  });
});
