import { describe, expect, it } from "vitest";
import { failureStreak, findAlwaysSkipped, findStalled, findUnrecovered, isReported, issueTitle, skippedReport, stalledReport } from "../lib/failing-workflows.mjs";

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

  it("job 이 0개인 실패 (워크플로 파일 오류) 는 유예 없이 바로 잡는다", () => {
    // 2026-07-03 incident-auto-close.yml: heredoc 종료 토큰 때문에 파싱 실패, jobs [] 로 30회 실패.
    // 파일을 고치기 전엔 스스로 복구되지 않고, 파일 안의 if: failure() 보고 단계도 돌지 않는다
    const broken = { ...run("failure", "2026-11-03T20:00:00Z", 9), jobs: 0 };
    expect(findUnrecovered(wf([broken]), NOW, 24)).toMatchObject([{ fileError: true, latest: { databaseId: 9 } }]);
    // 같은 시각이라도 job 이 돈 실패는 일시적일 수 있어 유예를 준다 (10초 안에 끝난 헬스체크 실패 등)
    expect(findUnrecovered(wf([{ ...broken, jobs: 1 }]), NOW, 24)).toEqual([]);
  });

  it("시간 초과로 cancelled 가 이어지면 실패처럼 잡는다", () => {
    // embed-on-push 2026-09-19~25: 10분 timeout 을 넘겨 7일 연속 cancelled — 실행 결과에 timed_out 은 안 남는다
    const runs = [25, 24, 23, 22, 21, 20, 19].map((d, i) => ({ ...run("cancelled", `2026-09-${d}T14:00:00Z`, 30 - i), jobs: 1 }));
    const found = findUnrecovered(wf([...runs, run("success", "2026-09-18T14:00:00Z")]), Date.parse("2026-09-26T00:00:00Z"), 24);
    expect(found).toMatchObject([{ count: 7, interrupted: 7, fileError: false, latest: { databaseId: 30 } }]);
  });

  it("동시 실행 대기 중 밀려난 cancelled (job 0개) 는 파일 오류로 보지 않고 유예를 준다", () => {
    // auto-ingest 2026-10-03: 같은 그룹 대기열에서 밀려난 실행은 job 이 만들어지기 전에 cancelled
    const superseded = { ...run("cancelled", "2026-11-03T20:00:00Z", 9), jobs: 0 };
    expect(findUnrecovered(wf([superseded]), NOW, 24)).toEqual([]);
    expect(findUnrecovered(wf([superseded, run("success", "2026-11-03T19:00:00Z")]), NOW, 24)).toEqual([]);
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

it("cancelled 는 연속에 들어가고 success 에서 끊긴다", () => {
  const runs = [run("cancelled", "c"), run("failure", "b"), run("cancelled", "a2"), run("success", "a"), run("cancelled", "0")];
  expect(failureStreak(runs).map((r) => r.createdAt)).toEqual(["c", "b", "a2"]);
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

describe("findStalled", () => {
  const H = 3_600_000;
  const START = Date.parse("2026-11-01T00:00:00Z");
  /** offsets(시간) 순서대로 실행된 기록을 gh 처럼 최신순으로 */
  const history = (offsets, event = "workflow_dispatch") =>
    offsets.map((h, i) => ({ event, conclusion: "success", createdAt: new Date(START + h * H).toISOString(), databaseId: i + 1 })).reverse();
  const daily = [0, 24, 48, 72, 96];
  const at = (h) => START + h * H;
  const stalled = (runs, hour) => findStalled([{ file: "a.yml", name: "A", runs }], at(hour), 24);

  it("성공만 하던 예약 작업이 멈추면 주기 + 유예 뒤에 잡는다", () => {
    expect(stalled(history(daily), 96 + 47)).toEqual([]);
    expect(stalled(history(daily), 96 + 49)).toMatchObject([{ file: "a.yml", everyHours: 24, latest: { databaseId: 5 } }]);
  });

  it("주간·월간 작업도 같은 규칙으로 본다", () => {
    const weekly = [0, 168, 336, 504];
    expect(stalled(history(weekly), 504 + 168 + 23)).toEqual([]);
    expect(stalled(history(weekly), 504 + 168 + 25)).toHaveLength(1);
    const monthly = [0, 744, 1464, 2208]; // 31일, 30일, 31일
    expect(stalled(history(monthly), 2208 + 744)).toEqual([]);
  });

  it("GitHub schedule 처럼 몇 시간씩 밀려도 주기로 인정한다", () => {
    const drift = history([0, 29, 48, 70, 101], "schedule");
    expect(stalled(drift, 101 + 31)).toEqual([]);
    expect(stalled(drift, 101 + 60)).toHaveLength(1);
  });

  it("사이에 수동 실행이 섞여도 주기를 찾는다", () => {
    expect(stalled(history([0, 24, 48, 50, 72, 96, 120]), 120 + 49)).toMatchObject([{ everyHours: 24 }]);
  });

  it("주기가 없는 작업은 오래 안 돌아도 뺀다", () => {
    expect(stalled(history([0, 1, 5, 90, 91, 400]), 5000)).toEqual([]); // 필요할 때만 손으로 실행
    expect(stalled(history(daily, "push"), 5000)).toEqual([]);
    expect(stalled(history(daily, "repository_dispatch"), 5000)).toEqual([]);
    expect(stalled(history([0, 24, 48]), 5000)).toEqual([]); // 이력이 짧아 판단 불가
    expect(stalled([], 5000)).toEqual([]);
  });
});

describe("stalledReport", () => {
  const item = (file, id) => ({ file, everyHours: 24, latest: { databaseId: id, createdAt: "2026-11-05T00:00:00Z" } });
  it("여러 개가 같이 멈춰도 이슈는 하나다", () => {
    const { title, body, key } = stalledReport([item("a.yml", 5), item("b.yml", 9)]);
    expect(title).toContain("2개");
    expect(body).toContain("a.yml");
    expect(body).toContain("b.yml");
    // 열려 있으면 내용이 달라져도, 닫혔으면 같은 중단인 동안 다시 만들지 않는다
    expect(isReported(key, [{ title, state: "CLOSED" }])).toBe(true);
    const later = stalledReport([item("a.yml", 50)]);
    expect(isReported(later.key, [{ title, state: "OPEN" }])).toBe(true);
    expect(isReported(later.key, [{ title, state: "CLOSED" }])).toBe(false);
  });
});

describe("findAlwaysSkipped", () => {
  const runs = (...cs) => cs.map((c, i) => run(c, `2026-12-${String(20 - i).padStart(2, "0")}T00:00:00Z`, 100 - i));

  it("최근 실행이 전부 skipped 면 잡는다", () => {
    expect(findAlwaysSkipped(wf(runs("skipped", "skipped", "skipped", "skipped", "skipped")))).toMatchObject([
      { file: "category-rebalance.yml", count: 5, latest: { databaseId: 100 } },
    ]);
  });

  it("조건부 job 이 가끔이라도 돌면 잡지 않는다 (예전 기준 5건 중 3건은 정상 워크플로도 걸림)", () => {
    expect(findAlwaysSkipped(wf(runs("skipped", "skipped", "skipped", "skipped", "success")))).toEqual([]);
  });

  it("실행이 5건 미만이면 판단하지 않는다", () => {
    expect(findAlwaysSkipped(wf(runs("skipped", "skipped", "skipped", "skipped")))).toEqual([]);
  });

  it("진행 중 실행(conclusion 빈 값)이 섞이면 잡지 않는다", () => {
    expect(findAlwaysSkipped(wf(runs("", "skipped", "skipped", "skipped", "skipped", "skipped")))).toEqual([]);
  });
});

describe("skippedReport", () => {
  it("가장 최근 실행 id 로 dedup key 를 만들고, 다음 날 같은 상태면 이미 알림으로 본다", () => {
    const skipped = [
      { file: "a.yml", count: 5, latest: run("skipped", "2026-12-20T00:00:00Z", 10) },
      { file: "b.yml", count: 20, latest: run("skipped", "2026-12-21T00:00:00Z", 30) },
    ];
    const { key, title, body } = skippedReport(skipped);
    expect(title).toBe("🚨 job 계속 건너뜀 — 2개 [run:30]");
    expect(body).toContain("| b.yml | 2026-12-21T00:00:00Z | 20건 |");
    expect(isReported(key, [{ title, state: "CLOSED" }])).toBe(true);
  });
});
