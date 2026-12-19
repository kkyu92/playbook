import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { spawnSync } from "child_process";

// ai-review-chain.yml 의 "Find target bot PR head" 단계를 그대로 꺼내 가짜 gh 로 실행한다.
// 2026-11: Journal 094/095 PR 이 Test Gate 에서 실패한 채 열려 있는 동안 auto-ingest 가 끝날 때마다
// 같은 내용에 빈 커밋을 올려 ai-review 를 다시 돌렸다 (094: 커밋 100개·실패 코멘트 377개, cycle 1626 수동 정리).
// 내용이 그대로면 재실행해도 결과가 같으므로, HEAD 가 이미 재발화 커밋이면 건너뛴다.
const WORKFLOW = path.join(process.cwd(), ".github", "workflows", "ai-review-chain.yml");

const FAKE_GH = `#!/bin/bash
case "$*" in
  "pr list"*) [ -n "$PR_HEAD_REF" ] && echo "$PR_HEAD_REF"; exit 0;;
  "api repos/"*"/commits/"*) printf '%s\\n' "$HEAD_MSG"; exit 0;;
esac
exit 1
`;

let dir;

function runStep(env) {
  const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
  const step = doc.jobs["re-trigger"].steps.find((s) => s.name === "Find target bot PR head");
  const script = path.join(dir, "step.sh");
  fs.writeFileSync(script, step.run);
  const out = path.join(dir, "out");
  fs.writeFileSync(out, "");
  const res = spawnSync("bash", ["-e", script], {
    encoding: "utf-8",
    env: {
      ...process.env,
      PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
      GITHUB_OUTPUT: out,
      GH_TOKEN: "x",
      REPO: "kkyu92/playbook",
      RUN_NAME: "🔭 Daily Ingest — GeekNews",
      PR_HEAD_REF: "auto-ingest/geeknews-20261219-0602",
      HEAD_MSG: "feat(auto-ingest): daily geeknews ingest 20261219-0602",
      ...env,
    },
  });
  return { ...res, output: fs.readFileSync(out, "utf-8") };
}

describe("ai-review-chain.yml — Find target bot PR head 단계", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "chain-step-"));
    fs.mkdirSync(path.join(dir, "bin"));
    fs.writeFileSync(path.join(dir, "bin", "gh"), FAKE_GH, { mode: 0o755 });
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("봇 커밋이 HEAD 인 새 PR 은 대상으로 고른다", () => {
    const r = runStep({});
    expect(r.status).toBe(0);
    expect(r.output).toContain("head=auto-ingest/geeknews-20261219-0602");
  });

  it("HEAD 가 이미 재발화 커밋이면 (내용 변화 없음) 다시 올리지 않는다", () => {
    const r = runStep({
      RUN_NAME: "🔄 Auto-Ingest from Worker",
      PR_HEAD_REF: "auto-ingest/journal-095",
      HEAD_MSG: "chore(trigger): re-fire ai-review after 🔄 Auto-Ingest from Worker",
    });
    expect(r.status).toBe(0);
    expect(r.output.trim()).toBe("head=");
    expect(r.stdout).toContain("already re-fired");
  });

  it("열린 봇 PR 이 없으면 건너뛴다", () => {
    const r = runStep({ PR_HEAD_REF: "" });
    expect(r.status).toBe(0);
    expect(r.output.trim()).toBe("head=");
  });
});
