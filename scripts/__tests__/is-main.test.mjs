import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { isMain } from "../lib/is-main.mjs";

// 복사본은 공백 든 폴더 + 그 폴더를 가리키는 심볼릭 링크 (os.tmpdir 자체도 macOS 에선 /private 링크)
let root, spaced, link;
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "is-main-"));
  spaced = path.join(root, "a b 한글");
  fs.mkdirSync(path.join(spaced, "lib"), { recursive: true });
  fs.copyFileSync(path.join(import.meta.dirname, "../lib/is-main.mjs"), path.join(spaced, "lib/is-main.mjs"));
  fs.writeFileSync(
    path.join(spaced, "cli.mjs"),
    'import { isMain } from "./lib/is-main.mjs";\nif (isMain(import.meta.url)) console.log("RAN");\n',
  );
  // 옛 비교 — 같은 경로에서 실제로 못 돌던 것을 함께 확인
  fs.writeFileSync(path.join(spaced, "old.mjs"), 'if (import.meta.url === `file://${process.argv[1]}`) console.log("RAN");\n');
  link = path.join(root, "link");
  fs.symlinkSync(spaced, link);
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const run = (file) => execFileSync(process.execPath, [file], { encoding: "utf-8" }).trim();

describe("isMain", () => {
  it("공백·한글 경로에서 직접 실행하면 참", () => {
    expect(run(path.join(spaced, "cli.mjs"))).toBe("RAN");
  });
  it("심볼릭 링크 경로에서 직접 실행하면 참", () => {
    expect(run(path.join(link, "cli.mjs"))).toBe("RAN");
  });
  it("옛 문자열 비교는 같은 경로에서 아무것도 안 했다 (cycle 1943 재현)", () => {
    expect(run(path.join(spaced, "old.mjs"))).toBe("");
    expect(run(path.join(link, "old.mjs"))).toBe("");
  });
  it("다른 파일에서 import 되면 거짓", () => {
    fs.writeFileSync(path.join(spaced, "importer.mjs"), 'import "./cli.mjs";\n');
    expect(run(path.join(spaced, "importer.mjs"))).toBe("");
  });
  it("argv[1] 이 없거나 없는 경로면 거짓 (예외 X)", () => {
    const url = pathToFileURL(path.join(spaced, "cli.mjs")).href;
    expect(isMain(url, undefined)).toBe(false);
    expect(isMain(url, path.join(root, "없음.mjs"))).toBe(false);
  });
});

// 저장소 스크립트가 옛 비교로 돌아가지 않게
describe("scripts 진입점 판정", () => {
  it("file://${process.argv[1]} 문자열 비교를 쓰는 스크립트가 없다", () => {
    const dir = path.join(import.meta.dirname, "..");
    const offenders = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".mjs"))
      .filter((f) => /file:\/\/\$\{process\.argv\[1\]\}/.test(fs.readFileSync(path.join(dir, f), "utf-8")));
    expect(offenders).toEqual([]);
  });
});
