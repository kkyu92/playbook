import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import matter from "gray-matter";

const SCRIPT = path.resolve("scripts/auto-connections.mjs");
const BODY = "배포가 실패하면 로그를 먼저 확인하고 원인을 찾는다. ".repeat(6);
let root;

function write(rel, fm, body = BODY) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `---\n${fm}\n---\n\n## 본문\n\n${body}\n`);
}
const run = (rel, ...args) => execFileSync("node", [SCRIPT, rel, ...args], { cwd: root, encoding: "utf-8", stdio: "pipe" });
const connections = (rel) => matter(fs.readFileSync(path.join(root, rel), "utf-8")).data.connections;

const JOURNAL = "content/journal/playbook-journal-100-supabase.mdx";

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "auto-conn-"));
  write("content/infrastructure/supabase-backup.mdx", 'title: "Supabase 백업 복원 검증"\nconnections: []');
  write("content/infrastructure/old-backup.mdx", 'title: "Supabase 백업 복원 옛 글"\nconnections: []\nstatus: archived');
  write("content/reports/week-1.mdx", 'title: "Supabase 백업 복원 실패 주간"\nconnections: []');
  write("content/agents/unrelated.mdx", 'title: "프롬프트 캐싱 전략"\nconnections: []', "토큰 비용을 줄이는 방법을 다룬다. ".repeat(8));
  write("docs/solutions/ci/supabase.md", 'title: "Supabase 백업 복원 실패"');
  // auto-ingest.yml 이 만드는 저널과 같은 모양 — connections 에 기본값이 이미 들어 있다
  write(JOURNAL, 'title: "Playbook Journal 100 — Supabase 백업 복원 실패"\nconnections: [journal/playbook-journal-000-bootstrap]');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("auto-connections", () => {
  it("기본 연결이 있는 저널에 관련 글을 추가하고, 실재하는 글만 가리킨다", () => {
    run(JOURNAL);
    expect(connections(JOURNAL)).toEqual([
      "journal/playbook-journal-000-bootstrap",
      "infrastructure/supabase-backup",
    ]);
  });

  it("상대 글은 고치지 않는다", () => {
    const target = path.join(root, "content/infrastructure/supabase-backup.mdx");
    const before = fs.readFileSync(target, "utf-8");
    run(JOURNAL);
    expect(fs.readFileSync(target, "utf-8")).toBe(before);
  });

  it("두 번 실행해도 결과가 같다", () => {
    run(JOURNAL);
    const once = fs.readFileSync(path.join(root, JOURNAL), "utf-8");
    run(JOURNAL);
    expect(fs.readFileSync(path.join(root, JOURNAL), "utf-8")).toBe(once);
  });

  it("할 일을 못 하면 실패로 끝난다", () => {
    expect(() => run("content/journal/none.mdx")).toThrow();
    write("content/journal/no-key.mdx", 'title: "Supabase 백업 복원"');
    expect(() => run("content/journal/no-key.mdx")).toThrow();
  });
});
