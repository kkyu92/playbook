import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import yaml from "js-yaml";

// Gemini 키 점검 워크플로 두 개 (cycle 1795).
// - smoke-test-gemini-keys 는 주 모델이 401·403·404·limit:0 이어도 성공으로 끝났다 → 실제 스크립트를 가짜 curl 로 돌려 확인
// - 주 모델 ID 가 클라이언트와 워크플로에 따로 적혀 있어, 클라이언트만 바꾸면 점검이 다른 모델을 본다 → 값 동기화 검사

const WF = path.join(process.cwd(), ".github", "workflows");
const load = (f) => yaml.load(fs.readFileSync(path.join(WF, f), "utf-8"));
const clientModel = fs
  .readFileSync(path.join(process.cwd(), "scripts", "lib", "gemini-client.mjs"), "utf-8")
  .match(/const MODEL = "([^"]+)"/)[1];

const smoke = load("smoke-test-gemini-keys.yml");
const health = load("gemini-key-health.yml");
const stepRun = (doc, job, prefix) => doc.jobs[job].steps.find((s) => s.name.startsWith(prefix)).run;

let dir;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gemini-wf-"));
  // -o 파일에 본문을 쓰고 상태 코드를 출력한다. 목록 조회와 생성 호출을 URL 로 구분
  fs.writeFileSync(
    path.join(dir, "curl"),
    `#!/bin/bash
out=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in -o) out=$2; shift ;; https://*) url=$1 ;; esac; shift
done
if [[ "$url" == *":generateContent"* ]]; then
  echo "$url" >> "$FAKE_LOG"
  printf '%s' "$FAKE_GEN_BODY" > "$out"; printf '%s' "$FAKE_GEN_CODE"
else
  printf '%s' '{"models":[{},{}]}' > "$out"; printf '%s' "\${FAKE_LIST_CODE:-200}"
fi
`,
    { mode: 0o755 },
  );
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

function run(script, env) {
  const log = path.join(dir, "urls.log");
  fs.rmSync(log, { force: true });
  const out = path.join(dir, "gh-output");
  fs.writeFileSync(out, "");
  const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GEMINI_MODEL: clientModel,
      PRIMARY: "k1",
      FALLBACK: "k2",
      FALLBACK_2: "",
      FALLBACK_3: "",
      FAKE_LOG: log,
      FAKE_GEN_BODY: "{}",
      GITHUB_OUTPUT: out,
      ...env,
    },
    encoding: "utf-8",
  });
  const urls = fs.existsSync(log) ? fs.readFileSync(log, "utf-8").trim().split("\n") : [];
  return { code: r.status, stdout: r.stdout, urls, output: fs.readFileSync(out, "utf-8") };
}

describe("주 모델 ID 동기화", () => {
  it("두 워크플로의 GEMINI_MODEL 이 gemini-client.mjs 의 MODEL 과 같다", () => {
    expect(smoke.env.GEMINI_MODEL).toBe(clientModel);
    expect(health.env.GEMINI_MODEL).toBe(clientModel);
  });
});

describe("smoke-test-gemini-keys — 주 모델 호출", () => {
  const script = stepRun(smoke, "smoke", "Per-key");

  it("모든 키가 200 이면 성공하고 주 모델만 호출한다", () => {
    const r = run(script, { FAKE_GEN_CODE: "200" });
    expect(r.code).toBe(0);
    expect(r.urls).toHaveLength(2);
    expect(r.urls.every((u) => u.includes(`/models/${clientModel}:generateContent`))).toBe(true);
  });

  it.each(["400", "401", "403", "404"])("주 모델 HTTP %s 면 실패한다", (code) => {
    const r = run(script, { FAKE_GEN_CODE: code });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("쓸 수 없는 키: PRIMARY FALLBACK");
  });

  it("limit:0 은 실패, 일반 일일 한도 429 는 성공", () => {
    const zero = run(script, { FAKE_GEN_CODE: "429", FAKE_GEN_BODY: '{"error":{"message":"Quota exceeded, limit: 0"}}' });
    expect(zero.code).not.toBe(0);
    const daily = run(script, { FAKE_GEN_CODE: "429", FAKE_GEN_BODY: '{"error":{"message":"Quota exceeded, limit: 250"}}' });
    expect(daily.code).toBe(0);
  });

  it("503 은 키 문제가 아니라 성공", () => {
    expect(run(script, { FAKE_GEN_CODE: "503" }).code).toBe(0);
  });

  it("listModels 가 실패해도 나머지 키를 계속 보고 마지막에 실패한다", () => {
    const r = run(script, { FAKE_GEN_CODE: "200", FAKE_LIST_CODE: "403" });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("=== FALLBACK ===");
  });
});

describe("gemini-key-health — 주 모델 호출", () => {
  const script = stepRun(health, "health", "각 키");

  it("주 모델 ID 로 호출하고 200 이면 unhealthy 가 비어 있다", () => {
    const r = run(script, { FAKE_GEN_CODE: "200" });
    expect(r.code).toBe(0);
    expect(r.urls[0]).toContain(`/models/${clientModel}:generateContent`);
    expect(r.output).toMatch(/^unhealthy=$/m);
  });

  it("주 모델 404 면 unhealthy 로 보고한다", () => {
    const r = run(script, { FAKE_GEN_CODE: "404" });
    expect(r.output).toMatch(/^unhealthy=PRIMARY \(HTTP 404\) \/ FALLBACK \(HTTP 404\)/m);
  });
});
