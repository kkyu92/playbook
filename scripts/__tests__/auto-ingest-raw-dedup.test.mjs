import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { spawnSync } from "child_process";

// auto-ingest.yml 의 "3-1. 재발 raw 중복 저장 차단" 구간만 꺼내 임시 git 저장소에서 실행한다.
// 이 구간이 어긋나면 외부 장애가 이어지는 동안 재발마다 main 커밋 + CI 가 생긴다
// (2026-12-11~15 5일간 61 커밋). cycle 1731 에서 넣고 1732 에서 한 번 고쳤는데 테스트가 없었다.
const WORKFLOW = path.join(process.cwd(), ".github", "workflows", "auto-ingest.yml");
const START = "# 3-1. 재발 raw 중복 저장 차단";
const END = "# git config — 모든 경로 공통";

const SLUG = "health-alert-production-api-health";
const FP = "health-alert-failure";

function dedupBlock() {
  const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
  const step = doc.jobs["auto-ingest"].steps.find((s) => typeof s.run === "string" && s.run.includes(START));
  if (!step) throw new Error(`auto-ingest.yml 에서 '${START}' 구간을 찾지 못함`);
  const from = step.run.indexOf(START);
  const to = step.run.indexOf(END, from);
  if (to < 0) throw new Error(`auto-ingest.yml 에서 '${END}' 표식을 찾지 못함`);
  return step.run.slice(from, to);
}

function raw({ date, runId, sha, detail = "production /api/health 체크가 실패했습니다." }) {
  const lines = [
    "---",
    `date: "${date}"`,
    'source: "kkyu92/moneyballscore"',
    `fingerprint: "${FP}"`,
    `run_url: "https://github.com/kkyu92/moneyballscore/actions/runs/${runId}"`,
    "---",
    "",
    "**Workflow**: health-alert",
    `**Run**: https://github.com/kkyu92/moneyballscore/actions/runs/${runId}`,
  ];
  if (sha) lines.push(`Commit: ${sha}`);
  lines.push("", detail, "");
  return lines.join("\n");
}

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);

let dir;

function git(...args) {
  const res = spawnSync("git", args, { cwd: dir, encoding: "utf-8" });
  if (res.status !== 0) throw new Error(`git ${args.join(" ")}: ${res.stderr}`);
  return res.stdout;
}

function commitRaw(name, content) {
  fs.writeFileSync(path.join(dir, "raw-sources", "_archive", name), content);
  git("add", "raw-sources");
  git("commit", "-q", "-m", `raw ${name}`);
}

// 워크플로가 이 구간에 들어올 때의 상태를 만든다: 새 raw 가 _archive/ 에 쓰여 있고 아직 add 전.
function runDedup(name, content) {
  const rawFile = `raw-sources/_archive/${name}`;
  fs.writeFileSync(path.join(dir, rawFile), content);
  const script = [
    "set -euo pipefail",
    dedupBlock(),
    'echo "RAW_FILE=$RAW_FILE"',
    'echo "WORKER_SHA=$WORKER_SHA"',
  ].join("\n");
  const res = spawnSync("bash", ["-c", script], {
    cwd: dir,
    encoding: "utf-8",
    env: { ...process.env, SLUG, FP_SHORT: FP, RAW_FILE: rawFile, BODY: content },
  });
  if (res.status !== 0) throw new Error(`dedup 구간 실행 실패: ${res.stderr}`);
  return {
    out: res.stdout,
    rawFile: res.stdout.match(/^RAW_FILE=(.*)$/m)[1],
    workerSha: res.stdout.match(/^WORKER_SHA=(.*)$/m)[1],
    pending: git("status", "--porcelain").trim(),
  };
}

describe("auto-ingest.yml — 재발 raw 중복 저장 차단 구간", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "auto-ingest-dedup-"));
    git("init", "-q");
    git("config", "user.email", "t@example.invalid");
    git("config", "user.name", "t");
    git("config", "commit.gpgsign", "false");
    fs.mkdirSync(path.join(dir, "raw-sources", "_archive"), { recursive: true });
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("다른 날 재발 — 날짜·run id·워커 sha 만 다르면 새 파일을 남기지 않는다", () => {
    const prev = `20261215-${SLUG}-${FP}.md`;
    commitRaw(prev, raw({ date: "2026-12-15", runId: "49578442673", sha: SHA_A }));

    const r = runDedup(`20261216-${SLUG}-${FP}.md`, raw({ date: "2026-12-16", runId: "49617248314", sha: SHA_B }));

    expect(r.out).toContain("♻️");
    expect(r.rawFile).toBe(`raw-sources/_archive/${prev}`);
    expect(r.pending).toBe(""); // 커밋할 것이 없어야 push 가 생략된다
    expect(r.workerSha).toBe(SHA_B); // sha 는 재발 코멘트용으로 남는다
  });

  it("같은 날 재발 — 덮어쓴 파일을 직전 내용으로 되돌린다", () => {
    const name = `20261215-${SLUG}-${FP}.md`;
    const first = raw({ date: "2026-12-15", runId: "49578442673" });
    commitRaw(name, first);

    const r = runDedup(name, raw({ date: "2026-12-15", runId: "49617248314" }));

    expect(r.out).toContain("♻️");
    expect(r.pending).toBe("");
    expect(fs.readFileSync(path.join(dir, r.rawFile), "utf-8")).toBe(first);
  });

  it("본문이 달라지면 새 raw 를 그대로 둔다", () => {
    commitRaw(`20261215-${SLUG}-${FP}.md`, raw({ date: "2026-12-15", runId: "1" }));
    const name = `20261216-${SLUG}-${FP}.md`;

    const r = runDedup(name, raw({ date: "2026-12-16", runId: "2", detail: "overall=fail — db 연결 실패" }));

    expect(r.out).not.toContain("♻️");
    expect(r.rawFile).toBe(`raw-sources/_archive/${name}`);
    expect(r.pending).toContain(name);
  });

  it("직전 raw 가 없으면 (첫 발생) 그대로 둔다", () => {
    commitRaw("20261215-other-slug-other-fp.md", raw({ date: "2026-12-15", runId: "1" }));
    const name = `20261216-${SLUG}-${FP}.md`;

    const r = runDedup(name, raw({ date: "2026-12-16", runId: "2" }));

    expect(r.out).not.toContain("♻️");
    expect(r.pending).toContain(name);
  });

  it("직전 raw 는 가장 최근 날짜 파일이다 — 더 오래된 파일과 같아도 최근 것과 다르면 저장한다", () => {
    commitRaw(`20261213-${SLUG}-${FP}.md`, raw({ date: "2026-12-13", runId: "1" }));
    commitRaw(`20261215-${SLUG}-${FP}.md`, raw({ date: "2026-12-15", runId: "2", detail: "overall=fail" }));
    const name = `20261216-${SLUG}-${FP}.md`;

    const r = runDedup(name, raw({ date: "2026-12-16", runId: "3" }));

    expect(r.out).not.toContain("♻️");
    expect(r.pending).toContain(name);
  });
});
