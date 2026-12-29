import { describe, it, expect } from "vitest";
import matter from "gray-matter";
import { buildEntry, kstToday, slugify } from "../new-entry.mjs";
import { slugFromTitle } from "../../src/lib/entry-slug";

// cycle 1881: pnpm new-entry 가 제목의 " 를 그대로 넣어 YAML 이 깨졌고, 그 파일 하나로 validate/lint 전체가 멈췄다.
describe("new-entry buildEntry", () => {
  const base = { category: "prompt-engineering", type: "entry", today: "2026-12-24" };

  it.each([
    ['RAG 검색 품질 "실험" 노트', "쿼리 확장: 효과 측정"],
    ["경로 C:\\temp\\x 정리", "백슬래시 \\ 포함"],
    ["# 해시로 시작", "- 대시로 시작"],
    ["콜론: 그리고 'single'", ""],
  ])("제목 %s 이 gray-matter 로 그대로 읽힌다", (title, description) => {
    const { data } = matter(buildEntry({ ...base, title, description }));
    expect(data.title).toBe(title);
    expect(data.description).toBe(description || title);
    expect(data.date).toBe("2026-12-24");
    expect(data.category).toBe("prompt-engineering");
  });

  it("til 은 TIL 본문 템플릿", () => {
    const { content } = matter(buildEntry({ ...base, type: "til", title: "t", description: "d" }));
    expect(content).toContain("## TIL");
  });
});

describe("kstToday", () => {
  it("UTC 15:30 (KST 다음날 00:30) 은 KST 날짜", () => {
    expect(kstToday(new Date("2026-12-23T15:30:00Z"))).toBe("2026-12-24");
  });
  it("UTC 14:59 는 같은 날", () => {
    expect(kstToday(new Date("2026-12-23T14:59:00Z"))).toBe("2026-12-23");
  });
});

describe("slugify", () => {
  it("앞뒤 공백·기호가 대시로 남지 않는다", () => {
    expect(slugify("  RAG 검색 품질 \"실험\" 노트 ")).toBe("rag-검색-품질-실험-노트");
    expect(slugify("— 시작 기호")).toBe("시작-기호");
  });
  it("쓸 문자가 없으면 빈 문자열 (CLI 가 거부)", () => {
    expect(slugify("!!! ???")).toBe("");
  });
  it("긴 한글 제목은 파일 이름 한도 안으로 자른다 (cycle 1952)", () => {
    const slug = slugify("가나다라마바사아자차 ".repeat(20));
    expect(encodeURIComponent(slug).length).toBeLessThanOrEqual(200);
    expect(Buffer.byteLength(`${slug}.mdx`)).toBeLessThan(255);
    expect(slug).not.toMatch(/-$/);
  });
});

// cycle 2002: 관리자 '발행' 은 1906 에 규칙을 고쳤는데 new-entry 는 옛 규칙이라 café → caf, 자모·일본어는 거부됐다
describe("slugify 와 관리자 발행 slug 는 같은 규칙", () => {
  it.each([
    ["café 가이드", "café-가이드"],
    ["カタカナ 入門", "カタカナ-入門"],
    ["ㅋㅋ 정리", "ㅋㅋ-정리"],
    ["무엇인가 ?", "무엇인가"],
    ["Don't Panic", "dont-panic"],
  ])("%s → %s", (title, expected) => {
    expect(slugify(title)).toBe(expected);
    expect(slugFromTitle(title)).toBe(expected);
  });
  it("쓸 문자가 없으면 new-entry 는 빈 문자열, 발행은 null", () => {
    expect(slugify("!!! ???")).toBe("");
    expect(slugFromTitle("!!! ???")).toBeNull();
  });
});
