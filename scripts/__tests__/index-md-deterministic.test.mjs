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
