import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import yaml from "js-yaml";

// cycle 1870 — 자동 머지 게이트 실물 대조에서 나온 세 가지.
// 1. `pnpm audit || true` 표가 로그에 묻혀 운영 의존성 high 3건(sharp 0.32.6)이 안 보였다 → ci.yml 이 run 요약 경고로 남긴다
// 2. sharp 0.32.6 은 @xenova/transformers 가 끌어온 것 → pnpm-workspace.yaml override 로 0.35.6 단일화
// 3. ai-review.yml 의 VERCEL_DEPLOY_HOOK 단계는 틀린 전제였다 (봇 머지도 Vercel 이 직접 배포) → 넣으면 배포 2회

const ROOT = process.cwd();
const WF = path.join(ROOT, ".github", "workflows");
const load = (f) => yaml.load(fs.readFileSync(path.join(WF, f), "utf-8"));
const step = (doc, job, prefix) => doc.jobs[job].steps.find((s) => s.name?.startsWith(prefix));

describe("ci.yml 운영 의존성 high 경고", () => {
  const run = step(load("ci.yml"), "test-and-build", "운영 의존성 high").run;
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-wf-"));
    fs.writeFileSync(path.join(dir, "pnpm"), `#!/bin/bash\nprintf '%s' "$FAKE_AUDIT"\n`, { mode: 0o755 });
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  const exec = (audit) =>
    spawnSync("bash", ["-e", "-c", run], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE_AUDIT: audit },
      encoding: "utf-8",
    });

  it("high 가 있으면 패키지 이름을 담은 ::warning:: 을 남기고 통과", () => {
    const audit = JSON.stringify({
      advisories: {
        1: { severity: "high", module_name: "sharp" },
        2: { severity: "high", module_name: "sharp" },
        3: { severity: "moderate", module_name: "katex" },
        4: { severity: "high", module_name: "parse5" },
      },
    });
    const r = exec(audit);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("::warning::운영 의존성 high 3건 (sharp, parse5)");
  });

  it("high 가 없으면 경고 없음", () => {
    const r = exec(JSON.stringify({ advisories: { 1: { severity: "low", module_name: "x" } } }));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("운영 의존성 high 0건");
    expect(r.stdout).not.toContain("::warning::");
  });

  it("감사 응답이 깨져도 실패하지 않고 경고만", () => {
    const r = exec("<html>410 Gone</html>");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("::warning::pnpm audit 응답을 해석하지 못함");
  });
});

describe("의존성 고정", () => {
  it("잠금 파일에 high 가 있는 sharp (<0.35.5) 가 없다", () => {
    const lock = fs.readFileSync(path.join(ROOT, "pnpm-lock.yaml"), "utf-8");
    const versions = [...lock.matchAll(/^ {2}sharp@(\d+)\.(\d+)\.(\d+)/gm)].map((m) => m.slice(1).map(Number));
    expect(versions.length).toBeGreaterThan(0);
    for (const [maj, min, patch] of versions) {
      expect(maj > 0 || min > 35 || (min === 35 && patch >= 5), `sharp@${maj}.${min}.${patch}`).toBe(true);
    }
  });
});

describe("ai-review.yml 배포", () => {
  it("Vercel 배포 훅을 부르지 않는다 (봇 머지도 Vercel App 이 배포 — 훅은 중복 배포)", () => {
    const steps = load("ai-review.yml").jobs["auto-merge"].steps;
    const offenders = steps.filter((s) => JSON.stringify(s).includes("VERCEL_DEPLOY_HOOK"));
    expect(offenders.map((s) => s.name)).toEqual([]);
  });
});
