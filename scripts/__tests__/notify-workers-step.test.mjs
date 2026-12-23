import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { spawnSync } from "child_process";

// notify-workers.yml 의 "Notify worker repos" 단계를 그대로 꺼내 가짜 gh 로 실행한다.
// run #64 (2026-12-14): silver-autopilot 에 hub-update 라벨이 없었고 `gh label create ... 2>/dev/null || true`
// 가 실패 사유를 지워 "label not found" 만 남았다. set -e 라 실패한 워커 뒤의 워커는 전달조차 안 되는 구조였다.
const WORKFLOW = path.join(process.cwd(), ".github", "workflows", "notify-workers.yml");

const FAKE_GH = `#!/bin/bash
args="$*"
echo "$1 $2 $(echo "$args" | grep -o 'kkyu92/[a-z-]*' | head -1)" >> "$GH_LOG"
[ "$1 $2" = "issue edit" ] && printf '%s\n' "$@" >> "$EDIT_LOG"
case "$args" in
  "issue list"*"$COMMENT_FAIL_REPO"*) printf '2\t%s\n' "$EXISTING_TITLE"; exit 0;;
  "issue list"*"$EXISTING_REPO"*) printf '7\t%s\n' "$EXISTING_TITLE"; exit 0;;
  "issue edit"*) exit 0;;
  "issue list"*) exit 0;;
  "issue comment"*"$COMMENT_FAIL_REPO"*) echo "GraphQL: Resource not accessible by personal access token (addComment)" >&2; exit 1;;
  "api repos/$FAIL_REPO/labels/hub-update"*) exit 1;;
  "api "*) exit 0;;
  "label create"*"$FAIL_REPO"*) echo "HTTP 403: Resource not accessible by personal access token" >&2; exit 1;;
  "label create"*) exit 0;;
  "issue create"*|"issue comment"*) echo "https://example.invalid/1"; exit 0;;
esac
`;

let dir;

function runStep(env) {
  const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
  const step = doc.jobs.notify.steps.find((s) => s.name === "Notify worker repos");
  const script = path.join(dir, "notify.sh");
  fs.writeFileSync(script, step.run.replaceAll("/tmp/", `${dir}/`));
  const res = spawnSync("bash", ["-e", script], {
    cwd: process.cwd(),
    encoding: "utf-8",
    env: {
      ...process.env,
      PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
      GH_LOG: path.join(dir, "gh.log"),
      EDIT_LOG: path.join(dir, "edit.log"),
      EXISTING_REPO: "none/none",
      EXISTING_TITLE: "📣 hub-update — 22 entries 흡수 대기 (2026-12-14)",
      GH_TOKEN: "x",
      HUB_REPO: "kkyu92/playbook",
      HUB_RUN_URL: "u",
      HUB_HEAD: "h",
      ONLY_WORKER: "",
      FAIL_REPO: "none/none",
      COMMENT_FAIL_REPO: "none/none",
      ...env,
    },
  });
  const calls = fs.existsSync(path.join(dir, "gh.log"))
    ? fs.readFileSync(path.join(dir, "gh.log"), "utf-8").trim().split("\n")
    : [];
  return { ...res, calls };
}

describe("notify-workers.yml — Notify worker repos 단계", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "notify-step-"));
    fs.mkdirSync(path.join(dir, "bin"));
    fs.writeFileSync(path.join(dir, "bin", "gh"), FAKE_GH, { mode: 0o755 });
    const entry = [{ title: "t", path: "content/x/y.mdx", description: "d" }];
    // 실패시킬 워커(blog-autopilot)가 알파벳순 첫 번째 — 뒤 워커가 계속 전달되는지 본다
    fs.writeFileSync(
      path.join(dir, "buckets.json"),
      JSON.stringify({ "blog-autopilot": entry, moneyball: entry, "silver-autopilot": entry }),
    );
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("한 워커가 실패해도 나머지 워커에 전달하고, 실패 사유를 출력한 뒤 exit 1", () => {
    const r = runStep({ FAIL_REPO: "kkyu92/blog-autopilot" });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("HTTP 403");
    expect(r.calls).toContain("issue create kkyu92/moneyballscore");
    expect(r.calls).toContain("issue create kkyu92/silver-autopilot");
    expect(r.calls).not.toContain("issue create kkyu92/blog-autopilot");
    expect(fs.readFileSync(path.join(dir, "notify-failed.txt"), "utf-8").trim()).toBe("blog-autopilot");
  });

  // run #65 (2026-12-15): 라벨은 있었지만 기존 이슈에 코멘트를 다는 호출이 PAT 권한으로 거부됐다.
  // 사유가 run 로그에만 있고 self-report 이슈에는 워커 이름뿐이었다.
  it("코멘트 추가가 권한으로 거부되면 사유와 조치 안내를 reasons 파일에 남긴다", () => {
    const r = runStep({ COMMENT_FAIL_REPO: "kkyu92/silver-autopilot" });
    expect(r.status).toBe(1);
    expect(r.calls).toContain("issue create kkyu92/blog-autopilot");
    expect(r.calls).toContain("issue comment kkyu92/silver-autopilot");
    expect(r.calls).not.toContain("issue edit kkyu92/silver-autopilot");
    const reasons = fs.readFileSync(path.join(dir, "notify-failed-reasons.txt"), "utf-8");
    expect(reasons).toContain("silver-autopilot (kkyu92/silver-autopilot)");
    expect(reasons).toContain("Resource not accessible by personal access token (addComment)");
    expect(reasons).toContain("GH_PAT 에 kkyu92/silver-autopilot 의 Issues 쓰기 권한이 없음");
  });

  it("라벨 생성 실패도 사유가 reasons 파일에 남는다", () => {
    runStep({ FAIL_REPO: "kkyu92/blog-autopilot" });
    const reasons = fs.readFileSync(path.join(dir, "notify-failed-reasons.txt"), "utf-8");
    expect(reasons).toContain("blog-autopilot (kkyu92/blog-autopilot): HTTP 403");
  });

  // cycle 1880: registered 에만 있고 workers 맵에 repo 가 없는 워커는 warning 후 skip → run success 로
  // 그 워커만 경보 없이 빠졌다. 이제 실패로 모아 self-report 이슈에 사유를 싣는다.
  it("workers 맵에 repo 가 없는 워커는 실패로 기록하고 나머지에는 전달한다", () => {
    const entry = [{ title: "t", path: "content/x/y.mdx", description: "d" }];
    fs.writeFileSync(path.join(dir, "buckets.json"), JSON.stringify({ ghost: entry, moneyball: entry }));
    const r = runStep({});
    expect(r.status).toBe(1);
    expect(r.calls).toContain("issue create kkyu92/moneyballscore");
    expect(fs.readFileSync(path.join(dir, "notify-failed.txt"), "utf-8").trim()).toBe("ghost");
    const reasons = fs.readFileSync(path.join(dir, "notify-failed-reasons.txt"), "utf-8");
    expect(reasons).toContain("workers.ghost.repo 가 없음");
  });

  it("전부 성공하면 exit 0", () => {
    const r = runStep({});
    expect(r.status).toBe(0);
    expect(r.calls.filter((c) => c.startsWith("issue create"))).toHaveLength(3);
  });

  it("only_worker 는 그 워커에만 전달 (부분 실패 복구 시 중복 알림 방지)", () => {
    const r = runStep({ ONLY_WORKER: "silver-autopilot" });
    expect(r.status).toBe(0);
    expect(r.calls.filter((c) => c.startsWith("issue"))).toEqual([
      "issue list kkyu92/silver-autopilot",
      "issue create kkyu92/silver-autopilot",
    ]);
  });

  // cycle 1852: 기존 이슈에 코멘트로 덧붙일 때 제목을 안 고쳐, 워커 세션 시작 훅(제목만 표시)에
  // moneyball #3320 이 140건 대기 중에 "22 entries 흡수 대기 (2026-12-14)" 로 보였다.
  it("기존 이슈에 덧붙이면 제목 건수를 누적치로, 날짜를 기간으로 갱신한다", () => {
    const r = runStep({ EXISTING_REPO: "kkyu92/moneyballscore", ONLY_WORKER: "moneyball" });
    expect(r.status).toBe(0);
    expect(r.calls).toEqual([
      "issue list kkyu92/moneyballscore",
      "issue comment kkyu92/moneyballscore",
      "issue edit kkyu92/moneyballscore",
    ]);
    const edit = fs.readFileSync(path.join(dir, "edit.log"), "utf-8").split("\n");
    expect(edit[2]).toBe("7");
    const today = new Date().toISOString().slice(0, 10);
    expect(edit[edit.indexOf("--title") + 1]).toBe(`📣 hub-update — 23 entries 흡수 대기 (2026-12-14~${today})`);
  });

  it("제목 형식을 못 읽으면 제목은 건드리지 않고 전달은 성공", () => {
    const r = runStep({ EXISTING_REPO: "kkyu92/moneyballscore", ONLY_WORKER: "moneyball", EXISTING_TITLE: "직접 고친 제목" });
    expect(r.status).toBe(0);
    expect(r.calls).not.toContain("issue edit kkyu92/moneyballscore");
    expect(r.stdout).toContain("제목에서 건수/날짜를 못 읽어 갱신 생략");
  });
});
