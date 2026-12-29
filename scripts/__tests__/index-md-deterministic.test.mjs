import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";

const SCRIPT = path.resolve("scripts/generate-content-manifest.mjs");

function writeEntry(dir, name, date) {
  fs.writeFileSync(
    path.join(dir, "content", "project-ops", `${name}.mdx`),
    `---\ntitle: "${name}"\ncategory: project-ops\ndate: "${date}"\ntags: [a]\ndescription: "d"\nconfidence: 1\n---\nbody\n`
  );
}

function generate(dir) {
  const r = spawnSync("node", [SCRIPT], {
    cwd: dir,
    encoding: "utf-8",
    env: { ...process.env, HUB_PROJECTS_CONF: path.join(dir, "none.conf") },
  });
  expect(r.status, r.stdout + r.stderr).toBe(0);
  return fs.readFileSync(path.join(dir, "INDEX.md"), "utf-8");
}

// cycle 1886: INDEX.md 첫머리에 생성 시각을 적어 글이 그대로여도 실행마다 바뀌었다.
// 그래서 build·dev·vitest 뒤 되돌리기 관례가 생겼고, 되돌리기가 진짜 변경분까지 지워
// 보관 6건이 빠진 INDEX 가 커밋됐다 (cycle 1884). 같은 글이면 같은 INDEX 여야 한다.
describe("INDEX.md — 같은 글이면 같은 내용 (cycle 1886)", () => {
  it("두 번 생성해도 한 글자도 다르지 않고, 글이 바뀌면 달라진다", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "index-det-"));
    try {
      fs.mkdirSync(path.join(dir, "content", "project-ops"), { recursive: true });
      writeEntry(dir, "old", "2026-12-01");
      writeEntry(dir, "new", "2026-12-20");

      const first = generate(dir);
      await new Promise((r) => setTimeout(r, 5)); // 시각을 적는다면 이 사이에 값이 달라진다
      const second = generate(dir);
      expect(second).toBe(first);
      expect(first).toContain("Latest entry date: 2026-12-20");
      expect(first).not.toMatch(/\d{2}:\d{2}:\d{2}/);

      writeEntry(dir, "newer", "2026-12-24");
      const third = generate(dir);
      expect(third).not.toBe(first);
      expect(third).toContain("Latest entry date: 2026-12-24");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// cycle 2011: 링크가 `wiki/<slug>` (사이트 URL 꼴) 여서 저장소 안에서 열리는 파일이 하나도 없었다.
// INDEX.md 의 소비자는 저장소를 보는 쪽(GitHub 화면·/ingest 에이전트)이므로 링크는 실제 파일이어야 한다.
describe("INDEX.md — 엔트리 링크가 저장소의 실제 파일 (cycle 2011)", () => {
  it("모든 링크가 INDEX.md 기준으로 존재하는 .mdx 파일을 가리킨다", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "index-link-"));
    try {
      fs.mkdirSync(path.join(dir, "content", "project-ops"), { recursive: true });
      writeEntry(dir, "alpha", "2026-12-01");
      writeEntry(dir, "beta", "2026-12-02");
      const index = generate(dir);
      const links = [...index.matchAll(/^- \[[^\]]*\]\(([^)]+)\)/gm)].map((m) => m[1]);
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(link).not.toMatch(/^wiki\//);
        expect(fs.existsSync(path.join(dir, link)), link).toBe(true);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
