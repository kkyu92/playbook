import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { findMissingRawSources } from "../lib/raw-source.mjs";

describe("findMissingRawSources", () => {
  let root;
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "raw-source-"));
    fs.mkdirSync(path.join(root, "raw-sources/_archive"), { recursive: true });
    fs.writeFileSync(path.join(root, "raw-sources/_archive/moved.md"), "");
    fs.writeFileSync(path.join(root, "raw-sources/active.md"), "");
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  const entry = (slug, raw_source) => ({ slug, frontmatter: { raw_source } });

  it("원본이 없으면 보고한다", () => {
    expect(findMissingRawSources([entry("journal/a", "raw-sources/_archive/gone.md")], root)).toEqual([
      { slug: "journal/a", raw: "raw-sources/_archive/gone.md" },
    ]);
  });

  it("_archive 로 옮겨진 원본과 아직 안 옮긴 원본은 정상", () => {
    const entries = [entry("journal/a", "raw-sources/moved.md"), entry("journal/b", "raw-sources/active.md")];
    expect(findMissingRawSources(entries, root)).toEqual([]);
  });

  it("raw_source 가 없는 entry 는 검사하지 않는다", () => {
    expect(findMissingRawSources([entry("ai/x", undefined)], root)).toEqual([]);
  });
});
