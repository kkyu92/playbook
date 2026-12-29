import { describe, it, expect } from "vitest";
import matter from "gray-matter";
import { needsWorkersTag, sanitizeWorkers, insertWorkersLine, buildPrompt, taggableWorkers } from "../lib/workers-tag.mjs";

const ALLOWED = ["playbook", "moneyball", "blog-autopilot", "silver-autopilot", "all"];
const BASE = `---
title: 테스트
connections: [a/b, c/d]
status: draft
---

본문
`;

describe("needsWorkersTag", () => {
  it("workers 필드가 없으면 대상", () => expect(needsWorkersTag(BASE)).toBe(true));
  it("명시적 빈 배열은 판단 완료로 존중", () =>
    expect(needsWorkersTag(BASE.replace("status: draft", "status: draft\nworkers: []"))).toBe(false));
});

describe("sanitizeWorkers", () => {
  it("미등록 이름과 playbook 제거, 중복 제거", () =>
    expect(sanitizeWorkers(["moneyball", "foo", "playbook", "moneyball"], ALLOWED)).toEqual(["moneyball"]));
  it("all 이 섞이면 all 단독", () =>
    expect(sanitizeWorkers(["moneyball", "all"], ALLOWED)).toEqual(["all"]));
  it("배열이 아니면 빈 배열", () => expect(sanitizeWorkers(null, ALLOWED)).toEqual([]));
});

describe("insertWorkersLine", () => {
  it("닫는 --- 직전에 삽입하고 다른 필드 서식은 그대로", () => {
    const out = insertWorkersLine(BASE, ["moneyball", "blog-autopilot"]);
    expect(out).toContain("connections: [a/b, c/d]\nstatus: draft\nworkers: [moneyball, blog-autopilot]\n---\n");
    expect(matter(out).data.workers).toEqual(["moneyball", "blog-autopilot"]);
    expect(matter(out).content).toBe(matter(BASE).content);
  });
  it("빈 결과도 [] 로 남겨 재분석 방지", () =>
    expect(matter(insertWorkersLine(BASE, [])).data.workers).toEqual([]));
  it("이미 workers 있으면 원문 유지", () => {
    const tagged = insertWorkersLine(BASE, ["all"]);
    expect(insertWorkersLine(tagged, ["moneyball"])).toBe(tagged);
  });
  it("frontmatter 없으면 원문 유지", () => expect(insertWorkersLine("본문만", ["all"])).toBe("본문만"));
});

describe("buildPrompt", () => {
  it("워커 설명과 entry 를 담는다", () => {
    const p = buildPrompt([{ path: "x.mdx", title: "T" }], { moneyball: { about: "야구" } });
    expect(p).toContain("- moneyball: 야구");
    expect(p).toContain('"path": "x.mdx"');
  });
});

describe("휴면 워커 (cycle 1999)", () => {
  const cfg = {
    registered: ["playbook", "moneyball", "silver"],
    special: ["all"],
    workers: { moneyball: { about: "야구" }, silver: { about: "영상", status: "dormant" } },
  };
  it("프롬프트 워커 목록에서 빠진다", () => {
    const p = buildPrompt([{ path: "x.mdx" }], cfg.workers);
    expect(p).toContain("- moneyball: 야구");
    expect(p).not.toContain("- silver");
  });
  it("LLM 이 골라도 정제에서 빠지고 all 은 남는다", () => {
    expect(sanitizeWorkers(["moneyball", "silver"], taggableWorkers(cfg))).toEqual(["moneyball"]);
    expect(sanitizeWorkers(["all"], taggableWorkers(cfg))).toEqual(["all"]);
  });
});
