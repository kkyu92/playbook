import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PROJECTS } from "../lib/scout-projects.mjs";

// 워커 등록부와 스카우트 목록 대조 (cycle 1876: silver-autopilot 이 등록 뒤 7개월 넘게 스카우트에서 빠져 있었다)
const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "workers.config.json"), "utf-8"));

describe("scout PROJECTS", () => {
  it("workers.config.json 에 등록된 워커 저장소를 전부 담는다", () => {
    const repos = new Set(PROJECTS.map((p) => p.repo));
    const missing = Object.entries(cfg.workers)
      .filter(([, w]) => !repos.has(w.repo))
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });

  it("허브(playbook) 를 담는다 — 허브 글 생성 경로", () => {
    expect(PROJECTS.some((p) => p.id === "playbook")).toBe(true);
  });

  it("등록부에 없는 저장소를 담지 않는다", () => {
    const known = new Set(["kkyu92/playbook", ...Object.values(cfg.workers).map((w) => w.repo)]);
    expect(PROJECTS.map((p) => p.repo).filter((r) => !known.has(r))).toEqual([]);
  });

  // 스카우트 direction 과 등록부의 휴면 표시가 어긋나면 한쪽 경로만 휴면 워커를 거른다 (cycle 1996 은 direction 만, 1999 에 등록부)
  it("direction 의 '상태: 휴면' 과 등록부 status: dormant 가 같은 워커를 가리킨다", () => {
    const byRepo = new Map(Object.values(cfg.workers).map((w) => [w.repo, w]));
    const mismatch = PROJECTS.filter((p) => byRepo.has(p.repo))
      .filter((p) => /상태: 휴면/.test(p.direction) !== (byRepo.get(p.repo).status === "dormant"))
      .map((p) => p.id);
    expect(mismatch).toEqual([]);
  });

  it("id 가 겹치지 않고 direction 이 비어 있지 않다", () => {
    expect(new Set(PROJECTS.map((p) => p.id)).size).toBe(PROJECTS.length);
    for (const p of PROJECTS) expect(p.direction.trim().length).toBeGreaterThan(50);
  });
});
