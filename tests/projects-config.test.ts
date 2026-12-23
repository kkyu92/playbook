import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PROJECTS } from "@/config/projects";

// 워커 등록부와 관제탑 목록 대조 (cycle 1877: silver-autopilot 이 등록 뒤 7개월 넘게 /projects 에서 빠져 있었다)
const cfg = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "workers.config.json"), "utf-8"),
) as { workers: Record<string, { repo: string }> };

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
