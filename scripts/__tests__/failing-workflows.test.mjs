import { describe, expect, it } from "vitest";
import { failureStreak, findUnrecovered, isReported, issueTitle } from "../lib/failing-workflows.mjs";

const run = (conclusion, createdAt, databaseId = 1) => ({ conclusion, createdAt, databaseId });
const wf = (runs) => [{ file: "category-rebalance.yml", name: "Rebalance", runs }];
const NOW = Date.parse("2026-11-03T21:00:00Z");

describe("findUnrecovered", () => {
  it("월 1회 작업은 한 번만 실패해도 하루 뒤 잡는다", () => {
    const found = findUnrecovered(wf([run("failure", "2026-11-01T21:00:00Z", 7), run("success", "2026-10-01T21:00:00Z")]), NOW, 24);
    expect(found).toMatchObject([{ file: "category-rebalance.yml", count: 1, latest: { databaseId: 7 } }]);
  });

  it("자주 도는 작업은 최신 실패가 방금이어도 첫 실패 시각으로 잰다", () => {
    const runs = [run("failure", "2026-11-03T20:00:00Z"), run("failure", "2026-11-01T20:00:00Z")];
    expect(findUnrecovered(wf(runs), NOW, 24)).toHaveLength(1);
  });

  it("조회한 실행이 전부 실패면 첫 실패 시각을 알 수 없으니 바로 잡는다", () => {
    // 매시간 실패하는 작업은 최근 3회만 보면 늘 2시간 전에 시작한 것처럼 보인다
    const runs = [20, 19, 18].map((h) => run("failure", `2026-11-03T${h}:00:00Z`));
    expect(findUnrecovered(wf(runs), NOW, 24, 3)).toMatchObject([{ count: 3 }]);
    expect(findUnrecovered(wf(runs), NOW, 24, 4)).toEqual([]);
    expect(findUnrecovered(wf([...runs.slice(0, 2), run("success", "2026-11-03T18:00:00Z")]), NOW, 24, 3)).toEqual([]);
  });

  it("방금 실패했거나 이미 복구된 작업은 뺀다", () => {
    expect(findUnrecovered(wf([run("failure", "2026-11-03T20:00:00Z")]), NOW, 24)).toEqual([]);
    expect(findUnrecovered(wf([run("success", "2026-11-02T00:00:00Z"), run("failure", "2026-11-01T00:00:00Z")]), NOW, 24)).toEqual([]);
    expect(findUnrecovered(wf([]), NOW, 24)).toEqual([]);
  });
});

it("건너뛴 실행과 진행 중인 실행은 실패를 가리지 않는다", () => {
  const runs = [run("", "d"), run("skipped", "c"), run("failure", "b"), run("success", "a"), run("failure", "0")];
  expect(failureStreak(runs).map((r) => r.createdAt)).toEqual(["b"]);
});

describe("isReported", () => {
  const f = { file: "category-rebalance.yml", latest: { databaseId: 7 } };
  it("같은 실행은 닫힌 이슈도 중복으로 본다", () => {
    expect(isReported(f, [{ title: issueTitle(f), state: "CLOSED" }])).toBe(true);
  });
  it("다른 실행이면 열린 이슈만 중복으로 본다", () => {
    const title = issueTitle({ ...f, latest: { databaseId: 6 } });
    expect(isReported(f, [{ title, state: "CLOSED" }])).toBe(false);
    expect(isReported(f, [{ title, state: "OPEN" }])).toBe(true);
  });
});
