import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { spawnSync } from "child_process";
import { workerRepos, requiredAccessMarkdown, unmappedWorkers } from "../pat-required-access.mjs";

// cycle 1812: PAT 갱신 안내가 playbook 저장소만 고르라고 적혀 있어, 그대로 갱신하면
// 워커 저장소 전달(notify-workers)·수집(incident-followup)·복구 판정(incident-auto-close)이 모두 끊겼다.
const ROOT = process.cwd();
const WORKFLOW = path.join(ROOT, ".github", "workflows", "pat-expiry-check.yml");
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, "workers.config.json"), "utf-8"));

describe("pat-required-access", () => {
  it("workers.config.json 의 워커 저장소를 모두 뽑는다", () => {
    const repos = workerRepos(CONFIG);
    for (const w of Object.values(CONFIG.workers)) expect(repos).toContain(w.repo);
  });

  it("허브 저장소를 맨 앞에, 중복 없이 둔다", () => {
    const md = requiredAccessMarkdown({ workers: { a: { repo: "o/a" }, b: { repo: "o/a" }, hub: { repo: "o/hub" } } }, "o/hub");
    const listed = md.split("\n").filter((l) => /^- `/.test(l));
    expect(listed).toEqual(["- `o/hub`", "- `o/a`"]);
    expect(md).toContain("2개 모두");
  });

  it("repo 가 없거나 형식이 틀린 항목은 버린다", () => {
    expect(workerRepos({ workers: { a: {}, b: { repo: "nope" }, c: { repo: "o/c" } } })).toEqual(["o/c"]);
    expect(workerRepos({})).toEqual([]);
  });
});

// cycle 1880: notify-workers 는 registered 로 대상을 고르고 workers 맵에서 repo 를 찾는다. 이 안내는 workers 맵만 본다.
// 두 목록이 어긋나면 알림도 PAT 안내도 그 워커를 조용히 빠뜨린다 — 등록부 자체를 대조한다.
describe("workers.config.json 등록부 대조", () => {
  it("registered(허브 제외) 와 workers 맵의 이름이 같다", () => {
    const registered = CONFIG.registered.filter((n) => n !== "playbook").sort();
    expect(Object.keys(CONFIG.workers).sort()).toEqual(registered);
    expect(unmappedWorkers(CONFIG)).toEqual([]);
  });

  it("repo 가 없는 등록 워커는 안내 맨 앞에 경고로 드러낸다", () => {
    const cfg = { registered: ["playbook", "a", "ghost", "bad"], workers: { a: { repo: "o/a" }, bad: { repo: "nope" } } };
    expect(unmappedWorkers(cfg)).toEqual(["bad", "ghost"]);
    const md = requiredAccessMarkdown(cfg, "o/hub");
    expect(md.split("\n")[0]).toContain("`bad`, `ghost`");
    expect(requiredAccessMarkdown(CONFIG, "kkyu92/playbook")).not.toContain("⚠️");
  });
});

describe("pat-expiry-check.yml 이슈 본문", () => {
  it("토큰이 없을 때 만드는 이슈 본문에 워커 저장소가 모두 들어간다 (워크플로 스텝을 그대로 실행)", () => {
    const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
    const steps = doc.jobs.check.steps;
    expect(steps.some((s) => s.uses?.startsWith("actions/checkout"))).toBe(true);
    const step = steps.find((s) => s.name === "Inspect GH_PAT expiry");

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pat-check-"));
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin);
    const captured = path.join(tmp, "body.md");
    // gh 스텁: issue list 는 빈 결과, issue create 는 --body-file 내용을 저장
    fs.writeFileSync(
      path.join(bin, "gh"),
      `#!/usr/bin/env bash
if [ "$1 $2" = "issue create" ]; then
  while [ $# -gt 0 ]; do [ "$1" = "--body-file" ] && cp "$2" "${captured}"; shift; done
fi
exit 0
`,
      { mode: 0o755 },
    );
    const script = step.run.replaceAll("/tmp/", `${tmp}/`);
    const r = spawnSync("bash", ["-c", script], {
      cwd: ROOT,
      encoding: "utf-8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_PAT_RAW: "", GITHUB_REPOSITORY: "kkyu92/playbook", THRESHOLD_DAYS: "14" },
    });
    expect(r.status, r.stderr).toBe(0);
    const body = fs.readFileSync(captured, "utf-8");
    expect(body).toContain("`kkyu92/playbook`");
    for (const w of Object.values(CONFIG.workers)) expect(body).toContain(`\`${w.repo}\``);
    expect(body).toContain("Issues: Read and write (notify-workers.yml");
    expect(body).not.toContain("${ACCESS}");
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
