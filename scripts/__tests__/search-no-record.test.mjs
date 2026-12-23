/**
 * search.mjs --no-record — 판정·감사용 검색은 data/search-hits.json 에 남기지 않는다 (cycle 1882).
 *
 * 배경: lint 의 Grave Candidates 는 "JIT 검색 hit 0" 을 조건으로 쓴다. curate 가 후보를 판정하려고
 * 그 글을 검색하면 hit 가 1 로 올라가 후보에서 빠졌다 — 감사가 지표를 바꿈 (1882 실측: 5건 중 3건).
 * 실제 저장소 파일을 건드리지 않도록 임시 폴더에 content/ 만 링크해 node 로 직접 부른다.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../..");
const SCRIPT = path.join(REPO, "scripts", "search.mjs");

let dir;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "search-no-record-"));
  fs.symlinkSync(path.join(REPO, "content"), path.join(dir, "content"));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const run = (...extra) =>
  execFileSync("node", [SCRIPT, "문서 마크다운 변환 파이프라인", "1", "--keyword", ...extra], {
    cwd: dir,
    encoding: "utf-8",
  });
const hitsFile = () => path.join(dir, "data", "search-hits.json");

describe("search.mjs 기록", () => {
  it("기본은 hit 를 기록한다 (대조군 — 이게 깨지면 아래 테스트도 의미 없음)", () => {
    run();
    expect(fs.existsSync(hitsFile())).toBe(true);
    const data = JSON.parse(fs.readFileSync(hitsFile(), "utf-8"));
    expect(data.searched).toBe(1);
  });

  it("--no-record 면 search-hits.json 을 쓰지 않는다", () => {
    const out = run("--no-record");
    expect(out.length).toBeGreaterThan(0);
    expect(fs.existsSync(hitsFile())).toBe(false);
  });
});
