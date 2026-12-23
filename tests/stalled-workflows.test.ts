import { describe, it, expect } from "vitest";
import { findStalledWorkflows, runBadge } from "@/lib/stalled-workflows";

const NOW = Date.parse("2026-12-24T08:00:00Z");
const run = (name: string, status: string, conclusion: string | null, createdAt: string) => ({
  name,
  status,
  conclusion,
  createdAt,
});

describe("findStalledWorkflows", () => {
  it("러너 없는 저장소: 매일 cancelled + 오늘 queued 16시간 → 멈춤 (silver-autopilot 실측 형태)", () => {
    const runs = [
      run("Run Pipeline", "queued", null, "2026-12-23T16:00:21Z"),
      run("Run Pipeline", "completed", "cancelled", "2026-12-22T16:00:20Z"),
      run("Run Pipeline", "completed", "cancelled", "2026-12-21T16:00:20Z"),
      run("Issue Agent", "completed", "success", "2026-12-07T06:10:00Z"),
    ];
    expect(findStalledWorkflows(runs, NOW)).toEqual([
      { name: "Run Pipeline", notExecuted: 3, lastCreatedAt: "2026-12-23T16:00:21Z" },
    ]);
  });

  it("한 번이라도 러너가 잡았으면(성공·실패) 멈춤 아님 — concurrency 취소가 섞인 바쁜 저장소", () => {
    const runs = [
      run("CI", "completed", "cancelled", "2026-12-24T07:00:00Z"),
      run("CI", "completed", "cancelled", "2026-12-24T06:00:00Z"),
      run("CI", "completed", "failure", "2026-12-24T05:00:00Z"),
    ];
    expect(findStalledWorkflows(runs, NOW)).toEqual([]);
  });

  it("방금 들어간 queued 는 세지 않는다", () => {
    const runs = [
      run("Deploy", "queued", null, "2026-12-24T07:50:00Z"),
      run("Deploy", "completed", "cancelled", "2026-12-23T07:50:00Z"),
    ];
    expect(findStalledWorkflows(runs, NOW)).toEqual([]);
  });

  it("취소 1회는 멈춤 아님", () => {
    expect(findStalledWorkflows([run("X", "completed", "cancelled", "2026-12-23T00:00:00Z")], NOW)).toEqual([]);
  });
});

describe("runBadge", () => {
  it("queued 는 진행중이 아니라 대기", () => {
    expect(runBadge({ status: "queued", conclusion: null }).label).toBe("◌ 대기");
    expect(runBadge({ status: "in_progress", conclusion: null }).label).toBe("● 진행중");
  });
  it("cancelled 는 중립 회색이 아니라 경고색", () => {
    expect(runBadge({ status: "completed", conclusion: "cancelled" }).tone).toBe("warning");
  });
});
