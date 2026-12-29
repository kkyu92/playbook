import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PROJECTS, registryStatus } from "@/config/projects";

// 워커 등록부와 관제탑 목록 대조 (cycle 1877: silver-autopilot 이 등록 뒤 7개월 넘게 /projects 에서 빠져 있었다)
const cfg = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "workers.config.json"), "utf-8"),
) as { workers: Record<string, { repo: string; status?: string }> };

describe("관제탑 PROJECTS", () => {
  it("workers.config.json 에 등록된 워커 저장소를 전부 담는다", () => {
    const repos = new Set(PROJECTS.map((p) => p.repo));
    const missing = Object.entries(cfg.workers)
      .filter(([, w]) => !repos.has(w.repo))
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });

  it("등록부에 없는 저장소를 담지 않는다", () => {
    const known = new Set(Object.values(cfg.workers).map((w) => w.repo));
    expect(PROJECTS.map((p) => p.repo).filter((r) => !known.has(r))).toEqual([]);
  });
});

// cycle 2000: 휴면은 등록부에만 있고 관제탑은 몰랐다. 관제탑은 registryStatus 로 등록부를 직접 읽는다
describe("registryStatus", () => {
  it("등록부의 status 를 저장소 기준으로 그대로 돌려준다", () => {
    for (const w of Object.values(cfg.workers)) {
      expect(registryStatus(w.repo).status).toBe(w.status);
    }
  });

  it("등록부에 없는 저장소는 상태 없음", () => {
    expect(registryStatus("kkyu92/none").status).toBeUndefined();
  });

  it("휴면 워커가 있으면 실제로 dormant 로 읽힌다 (깨진 입력: 상태 필드 이름이 바뀌면 실패)", () => {
    const dormant = Object.values(cfg.workers).filter((w) => w.status === "dormant");
    expect(dormant.length).toBeGreaterThan(0);
    for (const w of dormant) expect(registryStatus(w.repo).status).toBe("dormant");
  });
});
