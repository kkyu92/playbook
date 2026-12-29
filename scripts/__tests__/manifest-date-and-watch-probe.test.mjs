import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { probeNativeWatch } from "../lib/native-watch-probe.mjs";

const SCRIPT = path.resolve("scripts/generate-content-manifest.mjs");

function runManifest(dateLine) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "manifest-date-"));
  try {
    fs.mkdirSync(path.join(dir, "content", "project-ops"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "content", "project-ops", "probe.mdx"),
      `---\ntitle: "p"\ncategory: project-ops\n${dateLine}\ntags: [x]\ndescription: "d"\nconfidence: 1\nconnections: []\n---\nbody\n`
    );
    const r = spawnSync("node", [SCRIPT], {
      cwd: dir,
      encoding: "utf-8",
      env: { ...process.env, HUB_PROJECTS_CONF: path.join(dir, "none.conf") },
    });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe("generate-content-manifest — date 형식 (cycle 1883)", () => {
  it("따옴표 날짜는 통과", () => {
    const r = runManifest('date: "2026-12-24"');
    expect(r.status).toBe(0);
  });

  it("따옴표 없는 날짜는 TypeError 대신 파일 이름과 함께 실패", () => {
    const r = runManifest("date: 2026-12-24");
    expect(r.status).toBe(1);
    expect(r.out).toContain("project-ops/probe.mdx");
    expect(r.out).toContain("unquoted");
    expect(r.out).not.toContain("localeCompare");
  });
});

describe("probeNativeWatch (cycle 1883)", () => {
  it("fs.watch 가 바로 예외를 던지면 reject 없이 false + 임시 폴더 정리 (cycle 2005)", async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "probe-base-"));
    const orig = fs.watch;
    fs.watch = () => {
      throw Object.assign(new Error("EMFILE: too many open files, watch"), { code: "EMFILE" });
    };
    try {
      await expect(probeNativeWatch({ timeoutMs: 500, baseDir: base })).resolves.toBe(false);
      expect(fs.readdirSync(base)).toEqual([]);
    } finally {
      fs.watch = orig;
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  it("boolean 을 돌려주고 임시 폴더를 남기지 않는다", async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "probe-base-"));
    try {
      const ok = await probeNativeWatch({ timeoutMs: 800, baseDir: base });
      expect(typeof ok).toBe("boolean");
      expect(fs.readdirSync(base)).toEqual([]);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  it("폴더를 만들 수 없으면 false", async () => {
    const ok = await probeNativeWatch({ timeoutMs: 300, baseDir: "/nonexistent-dir-1883" });
    expect(ok).toBe(false);
  });
});
