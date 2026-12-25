import { describe, expect, it } from "vitest";
import { findSilentSources, inflowIssueTitle, isInflowReported, lessonDaysBySource, parseRawFrontmatter } from "../lib/lesson-inflow.mjs";

const MB = "kkyu92/moneyballscore";
const daily = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
const at = (d) => Date.parse(`${d}T12:00:00Z`);

describe("parseRawFrontmatter", () => {
  it("auto-ingest 가 남긴 앞머리를 읽는다", () => {
    const raw = '---\ndate: "2026-12-10"\nsource: "kkyu92/moneyballscore"\ntype: "worker-lesson"\nsubtype: "self-policy"\n---\n\nbody';
    expect(parseRawFrontmatter(raw)).toEqual({ date: "2026-12-10", source: MB, type: "worker-lesson" });
  });
  it("앞머리가 없으면 null", () => {
    expect(parseRawFrontmatter("# 그냥 글")).toBeNull();
  });
});

describe("lessonDaysBySource", () => {
  it("worker-lesson 만, 날짜는 중복 없이 오름차순", () => {
    const days = lessonDaysBySource([
      { date: "2026-12-02", source: MB, type: "worker-lesson" },
      { date: "2026-12-01", source: MB, type: "worker-lesson" },
      { date: "2026-12-02", source: MB, type: "worker-lesson" },
      { date: "2026-12-03", source: MB, type: "worker-incident" },
      null,
    ]);
    expect(days.get(MB)).toEqual(["2026-12-01", "2026-12-02"]);
  });
});

describe("findSilentSources", () => {
  it("매일 보내던 워커가 기준(3일)을 넘겨 멈추면 잡는다 — 2026-12-10 이후 moneyball", () => {
    const days = new Map([[MB, daily("2026-11-10", 31)]]); // 11-10 ~ 12-10
    expect(findSilentSources(days, at("2026-12-13"))).toEqual([]);
    expect(findSilentSources(days, at("2026-12-14"))).toMatchObject([{ source: MB, last: "2026-12-10", silentDays: 4, limitDays: 3 }]);
  });

  it("과거의 긴 멈춤 몇 번이 기준을 늘리지 않는다 (상위 25% 는 무시)", () => {
    const withPause = [...daily("2026-10-01", 5), ...daily("2026-10-20", 5), ...daily("2026-11-01", 25)];
    expect(findSilentSources(new Map([[MB, withPause]]), at("2026-11-30"))).toMatchObject([{ limitDays: 3 }]);
  });

  it("주 1회 보내는 워커는 주 단위로 본다", () => {
    const weekly = Array.from({ length: 12 }, (_, i) => new Date(Date.parse("2026-09-01T00:00:00Z") + i * 7 * 86_400_000).toISOString().slice(0, 10));
    const last = weekly.at(-1); // 11-17
    expect(findSilentSources(new Map([["w", weekly]]), at("2026-12-01"))).toEqual([]); // 14일 < 21
    expect(findSilentSources(new Map([["w", weekly]]), at("2026-12-10"))).toMatchObject([{ last, limitDays: 21 }]);
  });

  it("몇 번만 보낸 워커는 보지 않는다", () => {
    expect(findSilentSources(new Map([["kkyu92/blog-autopilot", ["2026-04-01", "2026-04-02", "2026-04-05"]]]), at("2026-12-26"))).toEqual([]);
  });
});

describe("isInflowReported", () => {
  const s = { source: MB, last: "2026-12-10" };
  it("같은 멈춤은 닫힌 이슈가 있어도 다시 만들지 않고, 재개 후 다시 멈추면 새로 만든다", () => {
    const issues = [{ title: inflowIssueTitle(s), state: "CLOSED" }];
    expect(isInflowReported(s, issues)).toBe(true);
    expect(isInflowReported({ ...s, last: "2026-12-20" }, issues)).toBe(false);
  });
});
