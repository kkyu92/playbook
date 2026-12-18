import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeConnectionSets, mergeConnectionsConflict } from "../resolve-rebase-conflicts.mjs";

const doc = (conn, body = "본문") => `---\ntitle: t\nconnections: [${conn.join(", ")}]\nstatus: draft\n---\n\n${body}\n`;

describe("mergeConnectionSets", () => {
  it("한쪽이 교체한 연결은 빼고, 다른 쪽이 더한 연결은 남긴다", () => {
    expect(mergeConnectionSets(["a", "b", "x"], ["a", "b", "y"], ["a", "b", "x", "z"])).toEqual(["a", "b", "y", "z"]);
  });
  it("양쪽이 같은 연결을 더하면 한 번만 남긴다", () => {
    expect(mergeConnectionSets(["a"], ["a", "z"], ["a", "z"])).toEqual(["a", "z"]);
  });
  it("theirs 쪽이 지운 연결도 뺀다", () => {
    expect(mergeConnectionSets(["a", "b"], ["a", "b", "c"], ["a"])).toEqual(["a", "c"]);
  });
});

describe("mergeConnectionsConflict", () => {
  it("connections 한 줄만 양쪽이 바꾼 경우 병합한다 (cycle 1768 × Daily Ingest 재현)", () => {
    const out = mergeConnectionsConflict(doc(["a", "x"]), doc(["a", "y"]), doc(["a", "x", "z"]));
    expect(out).toBe(doc(["a", "y", "z"]));
  });
  it("본문이 한쪽만 바뀌었으면 그 변경을 유지한다", () => {
    const out = mergeConnectionsConflict(doc(["a"]), doc(["a", "y"], "새 본문"), doc(["a", "z"]));
    expect(out).toBe(doc(["a", "y", "z"], "새 본문"));
  });
  it("본문도 양쪽이 다르게 바꿨으면 풀지 않는다", () => {
    expect(mergeConnectionsConflict(doc(["a"]), doc(["a", "y"], "우리 본문"), doc(["a", "z"], "저쪽 본문"))).toBeNull();
  });
  it("connections 줄이 없으면 풀지 않는다", () => {
    expect(mergeConnectionsConflict("---\ntitle: t\n---\n", doc(["a"]), doc(["b"]))).toBeNull();
  });
});

// batch-push.sh 는 rebase 중 작업 트리가 과거 커밋이라 이 스크립트를 mktemp 폴더에 복사해 실행한다.
// macOS 의 /var 는 /private/var 링크라, 진입점 판정이 경로 문자열을 그대로 비교하면 main() 이 안 돌고 exit 0 으로 끝났다
// (cycle 1800: 해소기가 "성공" 하는데 충돌이 그대로라 100회 돌고 실패).
describe("복사본 실행", () => {
  it("심볼릭 링크를 거친 경로에서 실행해도 main 이 돈다", () => {
    const real = fs.mkdtempSync(path.join(os.tmpdir(), "resolver-real-"));
    const link = `${real}-link`;
    fs.symlinkSync(real, link);
    try {
      fs.copyFileSync(path.join(import.meta.dirname, "../resolve-rebase-conflicts.mjs"), path.join(real, "r.mjs"));
      execFileSync("git", ["init", "-q", real]);
      const r = spawnSync("node", [path.join(link, "r.mjs")], { cwd: real, encoding: "utf8" });
      expect(r.stdout).toContain("충돌 파일 없음");
    } finally {
      fs.rmSync(link, { force: true });
      fs.rmSync(real, { recursive: true, force: true });
    }
  });
});
