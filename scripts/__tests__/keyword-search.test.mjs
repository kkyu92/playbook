/**
 * scripts/lib/keyword-search.mjs — 임베딩 불가 환경의 BM25 fallback.
 */
import { describe, it, expect } from "vitest";
import { tokenize, keywordSearch } from "../lib/keyword-search.mjs";

const chunk = (slug, title, h2, text) => ({ slug, title, h2_title: h2, chunk_text: text, source: "entry" });

describe("tokenize", () => {
  it("한글은 음절 bigram — 조사 붙은 어형도 같은 term 공유", () => {
    const a = tokenize("드리프트");
    const b = tokenize("드리프트를");
    expect(a).toEqual(["드리", "리프", "프트"]);
    for (const t of a) expect(b).toContain(t);
  });

  it("영문은 소문자 단어, 1자·불용어 제외", () => {
    expect(tokenize("How the Mermaid a CI")).toEqual(["mermaid", "ci"]);
  });

  it("한글·영문 혼합 단어 분리", () => {
    expect(tokenize("mdx렌더")).toEqual(["mdx", "렌더"]);
  });
});

describe("keywordSearch", () => {
  const chunks = [
    chunk("a/drift", "드리프트 감지 방법론", "감지 프로토콜", "세션 시작 시 git log 로 메모리 드리프트를 감지한다."),
    chunk("b/mermaid", "Mermaid 에러", "원인", "노드 라벨 괄호 때문에 mermaid 파서 에러."),
    chunk("c/cooking", "요리", "재료", "양파와 마늘을 볶는다."),
  ];

  it("관련 청크가 1위", () => {
    const { results } = keywordSearch("드리프트 감지 프로토콜", chunks, { topK: 3 });
    expect(results[0].slug).toBe("a/drift");
  });

  it("coverage 미달이면 no match (관련 없는 쿼리)", () => {
    const { results, best } = keywordSearch("양자역학 블랙홀 증발 이론", chunks);
    expect(results).toHaveLength(0);
    if (best) expect(best.coverage).toBeLessThan(0.5);
  });

  it("topK 제한", () => {
    const { results } = keywordSearch("에러 감지", chunks, { topK: 1, minCoverage: 0 });
    expect(results).toHaveLength(1);
  });

  it("빈 쿼리 / 빈 코퍼스", () => {
    expect(keywordSearch("", chunks).results).toEqual([]);
    expect(keywordSearch("드리프트", []).results).toEqual([]);
  });
});
