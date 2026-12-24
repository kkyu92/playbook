import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { spawnSync } from "child_process";

// ci.yml 의 의존성 감사 두 단계를 그대로 꺼내 가짜 pnpm 으로 실행한다.
// cycle 1898: 감사 서버가 {"error":{"code":"ERR_PNPM_AUDIT_BAD_RESPONSE"}} (410) 를 돌려주면
// critical 단계는 "해석하지 못함" 경고를 남기지만 high·moderate 단계는 "0건" 으로 정상처럼 보고했다.
const WORKFLOW = path.join(process.cwd(), ".github", "workflows", "ci.yml");

let dir;

function runStep(name, auditJson) {
  const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
  const step = doc.jobs["test-and-build"].steps.find((s) => s.name === name);
  const script = path.join(dir, "step.sh");
  fs.writeFileSync(script, step.run);
  fs.writeFileSync(path.join(dir, "audit.json"), auditJson);
  return spawnSync("bash", ["-e", script], {
    encoding: "utf-8",
    env: { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}`, AUDIT_FILE: path.join(dir, "audit.json") },
  });
}

const WARN = "운영 의존성 high·moderate 취약점 경고";
const CRIT = "운영 의존성 critical 취약점 차단";
const BAD = JSON.stringify({ error: { code: "ERR_PNPM_AUDIT_BAD_RESPONSE", message: "responded with 410" } });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ci-audit-"));
  fs.mkdirSync(path.join(dir, "bin"));
  const fake = path.join(dir, "bin", "pnpm");
  fs.writeFileSync(fake, '#!/bin/bash\ncat "$AUDIT_FILE"\nexit 1\n');
  fs.chmodSync(fake, 0o755);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("ci.yml 의존성 감사 단계", () => {
  it("감사 서버 오류 응답이면 high·moderate 단계도 해석 실패 경고 (0건 보고 X)", () => {
    const res = runStep(WARN, BAD);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("::warning::pnpm audit 응답을 해석하지 못함");
    expect(res.stdout).not.toContain("0건");
  });

  it("감사 서버 오류 응답이면 critical 단계는 경고만 남기고 통과", () => {
    const res = runStep(CRIT, BAD);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("critical 검사를 건너뜀");
  });

  it("정상 응답의 moderate 를 경고로 남김", () => {
    const ok = JSON.stringify({
      advisories: { 1: { severity: "moderate", module_name: "mermaid" }, 2: { severity: "low", module_name: "katex" } },
      metadata: { vulnerabilities: { critical: 0 } },
    });
    expect(runStep(WARN, ok).stdout).toContain("::warning::운영 의존성 moderate 1건 (mermaid)");
    expect(runStep(CRIT, ok).stdout).toContain("운영 의존성 critical 0건");
  });

  it("정상 응답에 high·moderate 가 없으면 0건", () => {
    const ok = JSON.stringify({ advisories: {}, metadata: { vulnerabilities: { critical: 0 } } });
    expect(runStep(WARN, ok).stdout).toContain("운영 의존성 high·moderate 0건");
  });

  it("critical 이 있으면 실패", () => {
    const res = runStep(CRIT, JSON.stringify({ advisories: {}, metadata: { vulnerabilities: { critical: 2 } } }));
    expect(res.status).not.toBe(0);
    expect(res.stdout).toContain("critical 취약점 2건");
  });
});
