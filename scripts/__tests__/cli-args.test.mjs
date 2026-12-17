import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { findUnknownArgs } from "../lib/cli-args.mjs";

const SCRIPTS = path.join(process.cwd(), "scripts");

// 옵션 하나로 "보기만" 과 "실제로 바꾸기" 가 갈리는 스크립트. 목록을 손으로 두지 않고 소스에서 찾아
// 새 스크립트가 검사를 빠뜨리면 여기서 실패한다.
const guarded = fs
  .readdirSync(SCRIPTS)
  .filter((f) => f.endsWith(".mjs"))
  .filter((f) => /includes\("--(dry-run|apply|fix-[a-z-]+|strict)"\)|^checkArgs\(/m.test(fs.readFileSync(path.join(SCRIPTS, f), "utf-8")));

describe("findUnknownArgs", () => {
  it("아는 옵션과 pnpm 이 넘기는 -- 는 통과", () => {
    expect(findUnknownArgs(["--", "--dry-run"], { flags: ["--dry-run"] })).toEqual([]);
  });
  it("오타와 위치 인자를 잡는다", () => {
    expect(findUnknownArgs(["--dryrun", "x"], { flags: ["--dry-run"] })).toEqual(["--dryrun", "x"]);
  });
  it("positional 이면 파일 이름은 받고 옵션 오타는 잡는다", () => {
    expect(findUnknownArgs(["a.mdx", "-n"], { flags: [], positional: true })).toEqual(["-n"]);
  });
});

describe("변경을 일으키는 스크립트는 모르는 인자로 실행되지 않는다", () => {
  let dir;
  // 검사가 빠진 스크립트가 있어도 실제 저장소·GitHub·홈 디렉토리에 닿지 않게 빈 폴더와 가짜 gh 로 실행한다.
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "cli-args-"));
    fs.writeFileSync(path.join(dir, "gh"), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  const run = (file, arg) =>
    spawnSync(process.execPath, [path.join(SCRIPTS, file), arg], {
      cwd: dir,
      env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir },
      encoding: "utf-8",
      input: "",
    });

  it("대상을 실제로 찾았다", () => {
    expect(guarded).toEqual(expect.arrayContaining(["raw-archive.mjs", "backfill-frontmatter.mjs", "lint-content.mjs"]));
  });

  // 소스 확인이 먼저 — 검사가 없는 스크립트는 실행하지 않는다 (backfill-frontmatter 는 cwd 와 무관하게 실제 content/ 를 본다).
  it.each(guarded)("%s", (file) => {
    expect(fs.readFileSync(path.join(SCRIPTS, file), "utf-8")).toMatch(/^checkArgs\(/m);
    const typo = run(file, "--dryrun");
    expect(typo.status).toBe(1);
    expect(typo.stderr).toContain("알 수 없는 인자: --dryrun");
    const help = run(file, "--help");
    expect(help.status).toBe(0);
    expect(help.stdout).toContain(`scripts/${file}`);
  });
});
