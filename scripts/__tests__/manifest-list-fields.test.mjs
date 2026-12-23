import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";

const SCRIPT = path.resolve("scripts/generate-content-manifest.mjs");

function runManifest(lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "manifest-list-"));
  try {
    fs.mkdirSync(path.join(dir, "content", "project-ops"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "content", "project-ops", "probe.mdx"),
      `---\ntitle: "p"\ncategory: project-ops\ndate: "2026-12-24"\ndescription: "d"\nconfidence: 1\n${lines}\n---\nbody\n`
    );
    const r = spawnSync("node", [SCRIPT], {
      cwd: dir,
      encoding: "utf-8",
      env: { ...process.env, HUB_PROJECTS_CONF: path.join(dir, "none.conf") },
    });
    const manifestPath = path.join(dir, "src", "generated", "content-manifest.json");
    const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf-8")) : null;
    return { status: r.status, out: r.stdout + r.stderr, manifest };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// cycle 1885: 목록 필드에 문자열 한 줄을 적으면 manifest 가 그대로 받아,
// connections 는 글자마다 그래프 노드(c, o, n, ...)가 생기고 tags 문자열은 화면의 tags.map 에서 죽는다.
describe("generate-content-manifest — 목록 필드 타입 (cycle 1885)", () => {
  it("배열이면 통과", () => {
    const r = runManifest("tags: [a, b]\nconnections: [project-ops/x]");
    expect(r.status).toBe(0);
    expect(r.manifest.entries[0].frontmatter.tags).toEqual(["a", "b"]);
  });

  it("connections 가 문자열이면 글자 노드 대신 파일 이름과 함께 실패", () => {
    const r = runManifest("tags: [a]\nconnections: project-ops/x");
    expect(r.status).toBe(1);
    expect(r.out).toContain("project-ops/probe.mdx");
    expect(r.out).toContain("connections");
    expect(r.out).not.toMatch(/probe → [a-z]\n/);
  });

  it("tags 가 쉼표 문자열이면 실패", () => {
    const r = runManifest("tags: a, b\nconnections: []");
    expect(r.status).toBe(1);
    expect(r.out).toContain("tags");
  });

  it("workers 에 숫자가 섞이면 실패", () => {
    const r = runManifest("tags: [a]\nworkers: [all, 3]");
    expect(r.status).toBe(1);
    expect(r.out).toContain("workers");
  });

  it("생략한 connections·workers 는 빈 배열로 통과", () => {
    const r = runManifest("tags: [a]");
    expect(r.status).toBe(0);
    expect(r.manifest.entries[0].frontmatter.connections).toEqual([]);
  });
});
