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

  it("한 단어라도 한국어 개념어·키워드는 검색 (cycle 1927 — 5자 이하 규칙이 정답 있는 질의를 버림)", () => {
    for (const q of ["하네스", "임베딩", "드리프트", "무덤", "tuist", "OAuth", "RAG", "MDX", "pnpm", "Shiki"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(true);
    }
  });

  it("검색할 내용 없는 한 단어는 skip", () => {
    for (const q of ["음", "뭐?", "ㅁㄴㅇㄹ", "?", "xyz", "a1"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(false);
    }
  });

  it("인사 단독(공백 포함)은 skip — 한글 인사도 매칭 (cycle 1686)", () => {
    for (const q of ["안녕하세요 ~", "감사합니다!", "thank you", "ㅋㅋ ㅋㅋ"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(false);
    }
  });

  it("인사말로 시작해도 뒤에 질문이 있으면 검색 (cycle 1686 false negative 회귀)", () => {
    for (const q of ["OK 응답인데 body 비어있음 에러", "hey 이거 mermaid 에러", "hi-res 이미지 캐싱", "ok 200 timeout"]) {
      expect(routeQuery(q).shouldSearch, q).toBe(true);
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
