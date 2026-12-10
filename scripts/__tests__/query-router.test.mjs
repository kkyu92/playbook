/**
 * scripts/lib/query-router.mjs + scripts/lib/no-match-ledger.mjs
 * cycle 1652 — 라우터가 정답 있는 한국어 개념 질문을 skip 하던 문제 회귀 방지.
 */
import { describe, it, expect } from "vitest";
import { routeQuery } from "../lib/query-router.mjs";
import { clearResolvedQuery } from "../lib/no-match-ledger.mjs";

describe("routeQuery", () => {
  it("키워드 목록에 없는 한국어 개념 질문도 검색한다", () => {
    for (const q of ["wiki grave 진단법", "양방향 무한성장 비전", "무덤 진단"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(true);
    }
  });

  it("인사와 공백 없는 짧은 한 단어는 skip", () => {
    for (const q of ["안녕", "ok", "감사합니다", "ㅇㅇ", "abc"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(false);
    }
  });

  it("에러/기술 키워드 분류는 그대로", () => {
    expect(routeQuery("Mermaid 렌더 에러").reason).toBe("error_keyword");
    expect(routeQuery("드리프트 감지 패턴").reason).toMatch(/^tech_keyword/);
  });
});

describe("clearResolvedQuery", () => {
  const make = () => ({
    noMatchQueryCounts: { "a 질문": 3, "b 질문": 1 },
    noMatchQueries: [
      { query: "a 질문", topScore: 0.3 },
      { query: "b 질문", topScore: 0.2 },
      { query: "a 질문", topScore: 0.4 },
    ],
  });

  it("해결된 질문을 count 와 ring buffer 양쪽에서 제거", () => {
    const data = make();
    expect(clearResolvedQuery(data, "a 질문")).toBe(true);
    expect(data.noMatchQueryCounts).toEqual({ "b 질문": 1 });
    expect(data.noMatchQueries.map((x) => x.query)).toEqual(["b 질문"]);
  });

  it("기록에 없는 질문/빈 질문은 변경 없음", () => {
    const data = make();
    expect(clearResolvedQuery(data, "없는 질문")).toBe(false);
    expect(clearResolvedQuery(data, null)).toBe(false);
    expect(Object.keys(data.noMatchQueryCounts)).toHaveLength(2);
    expect(data.noMatchQueries).toHaveLength(3);
  });

  it("구 schema (필드 없음) 에서도 throw 안 함", () => {
    expect(clearResolvedQuery({}, "a")).toBe(false);
  });
});
