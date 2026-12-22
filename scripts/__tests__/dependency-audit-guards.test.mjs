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
// cycle 1871 — 경고가 high 만 세는 동안 운영 moderate 10건 (mermaid 11.14.0) 이 보이지 않았다 → moderate 도 경고.
// protobufjs override 하한 '>=8.4.1' 은 잠금 버전 8.6.5 를 그대로 둬 패치(8.8.0) 로 올리지 못했다.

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
    expect(r.stdout).toContain("::warning::운영 의존성 moderate 1건 (katex)");
  });

  it("moderate 만 있어도 경고 (low 는 제외)", () => {
    const audit = JSON.stringify({
      advisories: {
        1: { severity: "moderate", module_name: "mermaid" },
        2: { severity: "moderate", module_name: "mermaid" },
        3: { severity: "low", module_name: "katex" },
      },
    });
    const r = exec(audit);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("::warning::운영 의존성 moderate 2건 (mermaid)");
    expect(r.stdout).not.toContain("high");
    expect(r.stdout).not.toContain("katex");
  });

  it("high·moderate 가 없으면 경고 없음", () => {
    const r = exec(JSON.stringify({ advisories: { 1: { severity: "low", module_name: "x" } } }));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("운영 의존성 high·moderate 0건");
    expect(r.stdout).not.toContain("::warning::");
  });

  it("감사 응답이 깨져도 실패하지 않고 경고만", () => {
    const r = exec("<html>410 Gone</html>");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("::warning::pnpm audit 응답을 해석하지 못함");
  });
});

describe("의존성 고정", () => {
  const lock = fs.readFileSync(path.join(ROOT, "pnpm-lock.yaml"), "utf-8");
  const atLeast = (a, b) => {
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return true;
  };
  // 잠금 파일의 해당 패키지 모든 버전이 패치 버전 이상인가 — override 하한이나 package.json 범위만 보면
  // 이미 잠긴 낮은 버전이 그대로 남는다 (protobufjs '>=8.4.1' → 8.6.5 사례).
  it.each([
    ["sharp", [0, 35, 5]], // high 3건 (libvips/libheif/librsvg) — cycle 1870
    ["mermaid", [11, 16, 1]], // moderate 10건 (classDef CSS 주입·sanitize·DoS) — cycle 1871
    ["protobufjs", [8, 8, 0]], // moderate 4건 (proto 파싱 DoS 등) — cycle 1871
  ])("잠금 파일의 %s 가 모두 %j 이상", (name, min) => {
    const versions = [...lock.matchAll(new RegExp(`^ {2}'?${name}@(\\d+)\\.(\\d+)\\.(\\d+)`, "gm"))].map((m) =>
      m.slice(1).map(Number),
    );
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect(atLeast(v, min), `${name}@${v.join(".")}`).toBe(true);
  });
});

describe("ai-review.yml 배포", () => {
  it("Vercel 배포 훅을 부르지 않는다 (봇 머지도 Vercel App 이 배포 — 훅은 중복 배포)", () => {
    const steps = load("ai-review.yml").jobs["auto-merge"].steps;
    const offenders = steps.filter((s) => JSON.stringify(s).includes("VERCEL_DEPLOY_HOOK"));
    expect(offenders.map((s) => s.name)).toEqual([]);
  });
});
