import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import yaml from "js-yaml";

// silent-skip-tracker.yml 의 Scan 단계 bash 를 그대로 꺼내 가짜 gh 로 실행한다.
// cycle 1850: 이 단계가 failure 도 세서 find-failing-workflows.mjs(같은 워크플로의 다음 단계) 와 같은 실패를
// 제목이 다른 이슈 2건으로 보고했고, fp 에 최신 실행 head_sha 를 넣어 예약 작업은 매일 새 이슈를 만들었다.
const doc = yaml.load(fs.readFileSync(path.join(process.cwd(), ".github/workflows/silent-skip-tracker.yml"), "utf-8"));
const scanScript = doc.jobs.scan.steps.find((s) => s.name === "Scan tracked workflows").run;

function runScan(conclusionsBySha, openIssueTitles = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sst-"));
  const created = path.join(dir, "created.txt");
  // 실행마다 다른 head_sha — 예약 작업이 매일 바뀐 main HEAD 에서 도는 상황
  const runs = conclusionsBySha.map((c, i) => ({ conclusion: c, createdAt: "2026-12-21T00:00:00Z", databaseId: i + 1, headSha: `sha${i}`.padEnd(40, "0") }));
  fs.writeFileSync(path.join(dir, "runs.json"), JSON.stringify(runs));
  fs.writeFileSync(path.join(dir, "issues.txt"), openIssueTitles.join("\n"));
  fs.writeFileSync(
    path.join(dir, "gh"),
    `#!/bin/bash
case "$1 $2" in
  "run list") cat "${dir}/runs.json" ;;
  "issue list")
    q=$(printf '%s\\n' "$@" | grep '^in:title ' | sed 's/^in:title //')
    if grep -qF -- "$q" "${dir}/issues.txt"; then echo 7; fi ;;
  "issue create") printf '%s\\n' "$*" >> "${created}" ;;
esac
`,
    { mode: 0o755 },
  );
  execFileSync("bash", ["-c", scanScript], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, REPO: "o/r" }, encoding: "utf8" });
  return fs.existsSync(created) ? fs.readFileSync(created, "utf8").trim().split("\n") : [];
}

describe("silent-skip-tracker Scan 단계", () => {
  it("failure 만 이어지면 이슈를 만들지 않는다 (find-failing-workflows 담당)", () => {
    expect(runScan(["failure", "failure", "failure", "failure", "success"])).toEqual([]);
  });

  it("skipped 3건이면 워크플로마다 이슈를 만든다", () => {
    const created = runScan(["skipped", "skipped", "skipped", "success", "success"]);
    expect(created).toHaveLength(2); // 감시 대상 2개 모두 같은 가짜 응답
    expect(created[0]).toContain("[silent-skip-daily-ingest-geeknews]");
  });

  it("head_sha 가 바뀌어도 열린 이슈가 있으면 새로 만들지 않는다", () => {
    const open = ["[organism] daily-ingest-geeknews silent-skip [silent-skip-daily-ingest-geeknews] @ 2026-12-20", "[organism] curate-routine silent-skip [silent-skip-curate-routine] @ 2026-12-20"];
    expect(runScan(["skipped", "skipped", "skipped"], open)).toEqual([]);
  });
});
