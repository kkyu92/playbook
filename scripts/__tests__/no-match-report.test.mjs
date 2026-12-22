import { describe, it, expect } from "vitest";
import { rankNoMatch } from "../lib/no-match-report.mjs";

function entry(query, topScore, mode, timestamp) {
  return { query, topScore, timestamp, ...(mode ? { mode } : {}) };
}

describe("rankNoMatch", () => {
  it("같은 횟수면 최근 질문이 먼저 — topK 에서 새 질문이 잘리지 않는다", () => {
    const log = [];
    const counts = {};
    for (let i = 0; i < 25; i++) {
      const q = `q${i}`;
      log.push(entry(q, 0.82, undefined, `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
      counts[q] = 1;
    }
    const top = rankNoMatch({ noMatchQueries: log, noMatchQueryCounts: counts }, { topK: 20 });
    expect(top[0].query).toBe("q24");
    expect(top.map((r) => r.query)).not.toContain("q0");
  });

  it("횟수가 많으면 오래돼도 앞", () => {
    const top = rankNoMatch({
      noMatchQueries: [entry("old", 0.3, "keyword", "2026-01-01T00:00:00Z"), entry("new", 0.3, "keyword", "2026-12-01T00:00:00Z")],
      noMatchQueryCounts: { old: 3, new: 1 },
    });
    expect(top.map((r) => r.query)).toEqual(["old", "new"]);
  });

  it("키워드 coverage 는 키워드 기준으로 — 0.49 는 거의 매칭, 0.15 는 완전 부재", () => {
    const top = rankNoMatch({
      noMatchQueries: [entry("near-kw", 0.49, "keyword", "2026-12-02T00:00:00Z"), entry("far-kw", 0.15, "keyword", "2026-12-01T00:00:00Z")],
      noMatchQueryCounts: { "near-kw": 1, "far-kw": 1 },
    });
    expect(Object.fromEntries(top.map((r) => [r.query, r.kind]))).toEqual({ "near-kw": "near", "far-kw": "absent" });
  });

  it("의미 검색 (mode 없음) 은 코사인 경계 0.80 — 0.83 은 거의, 0.70 은 부재", () => {
    const top = rankNoMatch({
      noMatchQueries: [entry("near-sem", 0.83, undefined, "2026-12-02T00:00:00Z"), entry("far-sem", 0.7, undefined, "2026-12-01T00:00:00Z")],
      noMatchQueryCounts: { "near-sem": 1, "far-sem": 1 },
    });
    expect(top.find((r) => r.query === "near-sem")).toMatchObject({ kind: "near", mode: "semantic" });
    expect(top.find((r) => r.query === "far-sem").kind).toBe("absent");
  });

  it("ring buffer 에서 빠진 질문은 점수 없음으로 unknown", () => {
    const top = rankNoMatch({ noMatchQueries: [], noMatchQueryCounts: { gone: 2 } });
    expect(top).toEqual([{ query: "gone", count: 2, best: null, mode: "semantic", lastSeen: null, kind: "unknown" }]);
  });

  it("rescore: 기록 뒤에 글이 생겨 지금 기준을 넘는 키워드 질문은 resolved — topK 자리를 차지하지 않는다", () => {
    const log = [entry("written", 0.15, "keyword", "2026-12-03T00:00:00Z"), entry("still", 0.2, "keyword", "2026-12-02T00:00:00Z"), entry("sem", 0.7, undefined, "2026-12-01T00:00:00Z")];
    const now = { written: 0.62, still: 0.44, sem: 0.99 };
    const top = rankNoMatch({ noMatchQueries: log, noMatchQueryCounts: { written: 1, still: 1, sem: 1 } }, { topK: 2, rescore: (q) => now[q] });
    expect(top.map((r) => [r.query, r.kind, r.best])).toEqual([
      ["still", "near", 0.44], // 지금 값으로 다시 분류 (0.2 부재 → 0.44 거의)
      ["sem", "absent", 0.7], // 의미 검색 기록은 다시 재지 않음
      ["written", "resolved", 0.62],
    ]);
  });
});
