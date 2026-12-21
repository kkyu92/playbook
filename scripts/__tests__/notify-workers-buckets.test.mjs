import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";

// notify-workers.mjs 를 실제 workflow 와 같은 방식(cwd=레포 루트, stdin 으로 경로 목록)으로 부른다.
// cycle 1845: 1843 curate 가 보관(archived)한 글 2편이 run #70 으로 세 워커에 "흡수 대기"로 전달됨.
const SCRIPT = path.join(process.cwd(), "scripts", "notify-workers.mjs");

let dir;

function entry(name, fm) {
  const p = path.join(dir, "content", "agents", `${name}.mdx`);
  fs.writeFileSync(p, `---\n${fm}\n---\n\n본문\n`);
  return `content/agents/${name}.mdx`;
}

function run(files) {
  const res = spawnSync("node", [SCRIPT], { cwd: dir, input: files.join("\n"), encoding: "utf-8" });
  expect(res.status, res.stderr).toBe(0);
  return JSON.parse(res.stdout);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "notify-buckets-"));
  fs.mkdirSync(path.join(dir, "content", "agents"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "workers.config.json"),
    JSON.stringify({ registered: ["playbook", "moneyball", "silver-autopilot"] }),
  );
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("notify-workers buckets", () => {
  it("보관(archived) 글은 어느 워커에도 보내지 않는다", () => {
    const live = entry("live", 'title: 살아있는 글\nstatus: draft\nworkers: ["moneyball", "silver-autopilot"]');
    const archived = entry("old", 'title: 보관 글\nstatus: archived\nworkers: ["all"]');
    const buckets = run([live, archived]);
    expect(buckets.moneyball.map((e) => e.path)).toEqual([live]);
    expect(buckets["silver-autopilot"].map((e) => e.path)).toEqual([live]);
  });

  it("보관 글만 바뀌면 빈 묶음 — workflow 가 '영향 워커 0건' 으로 skip", () => {
    const archived = entry("old", 'title: 보관 글\nstatus: archived\nworkers: ["moneyball"]');
    expect(run([archived])).toEqual({});
  });

  it("all 은 playbook 을 뺀 등록 워커 전부", () => {
    const e = entry("all", 'title: 공통\nstatus: complete\nworkers: ["all"]');
    expect(Object.keys(run([e])).sort()).toEqual(["moneyball", "silver-autopilot"]);
  });
});
