import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// 임시 폴더를 만들고 지우지 않는 테스트는 vitest 실행마다 폴더를 쌓는다.
// cycle 2006 실측: ui-smoke-entry 154 · solution-scan 330 · gap-pull-rejections 168 개가 11일 동안 TMPDIR 에 남음.
const ROOT = join(import.meta.dirname, "..", "..");
const DIRS = ["scripts/__tests__", "tests"];
const CLEANUP = /rmSync|\brm\(|onTestFinished\(\s*\(\)\s*=>\s*\w*\.?rm/;

export function leakyTestFiles(files) {
  return files.filter(({ text }) => /mkdtemp/.test(text) && !CLEANUP.test(text)).map(({ name }) => name);
}

describe("테스트가 만든 임시 폴더는 지운다 (cycle 2006)", () => {
  it("판정: mkdtemp 만 있으면 걸리고 rmSync 가 있으면 통과", () => {
    expect(
      leakyTestFiles([
        { name: "a", text: 'const d = mkdtempSync(join(tmpdir(), "a-"));' },
        { name: "b", text: 'const d = mkdtempSync(x);\nafterAll(() => rmSync(d, { recursive: true }));' },
        { name: "c", text: "no temp dir here" },
      ]),
    ).toEqual(["a"]);
  });

  it("저장소의 모든 테스트 파일", () => {
    const files = DIRS.flatMap((d) =>
      readdirSync(join(ROOT, d))
        .filter((f) => /\.test\.(mjs|ts)$/.test(f))
        .map((f) => ({ name: `${d}/${f}`, text: readFileSync(join(ROOT, d, f), "utf8") })),
    );
    expect(files.length).toBeGreaterThan(50);
    expect(leakyTestFiles(files)).toEqual([]);
  });
});
