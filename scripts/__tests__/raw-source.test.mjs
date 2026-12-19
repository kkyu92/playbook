import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { findMissingRawSources, findStaleRawSources, relinkRawSource } from "../lib/raw-source.mjs";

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

describe("findStaleRawSources / relinkRawSource (cycle 1818)", () => {
  let root;
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "raw-stale-"));
    fs.mkdirSync(path.join(root, "raw-sources/_archive"), { recursive: true });
    fs.writeFileSync(path.join(root, "raw-sources/_archive/moved.md"), "");
    fs.writeFileSync(path.join(root, "raw-sources/active.md"), "");
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  const entry = (slug, raw_source) => ({ slug, frontmatter: { raw_source } });

  it("옮겨진 원본을 옛 경로로 가리키면 실제 위치와 함께 보고한다", () => {
    expect(findStaleRawSources([entry("journal/a", "raw-sources/moved.md")], root)).toEqual([
      { slug: "journal/a", raw: "raw-sources/moved.md", actual: "raw-sources/_archive/moved.md" },
    ]);
  });

  it("정확한 경로와 어디에도 없는 원본은 stale 이 아니다", () => {
    const entries = [
      entry("a", "raw-sources/_archive/moved.md"),
      entry("b", "raw-sources/active.md"),
      entry("c", "raw-sources/gone.md"),
    ];
    expect(findStaleRawSources(entries, root)).toEqual([]);
  });

  it("relinkRawSource 는 frontmatter 의 raw_source 줄만 바꾸고 따옴표를 유지한다", () => {
    const quoted = '---\ntitle: "x"\nraw_source: "raw-sources/a.md"\n---\n\nraw_source: raw-sources/a.md 본문\n';
    expect(relinkRawSource(quoted, "raw-sources/_archive/a.md")).toBe(
      '---\ntitle: "x"\nraw_source: "raw-sources/_archive/a.md"\n---\n\nraw_source: raw-sources/a.md 본문\n',
    );
    const bare = "---\nraw_source: raw-sources/a.md\nstatus: done\n---\nbody";
    expect(relinkRawSource(bare, "raw-sources/_archive/a.md")).toBe("---\nraw_source: raw-sources/_archive/a.md\nstatus: done\n---\nbody");
    expect(relinkRawSource("---\ntitle: x\n---\n", "p")).toBeNull();
  });
});

describe("raw-archive.mjs 실제 실행 (curate-routine 과 같은 호출)", () => {
  it("raw 를 _archive 로 옮기고 그 글과 예전에 옮긴 글의 raw_source 를 고친다", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "raw-archive-run-"));
    try {
      fs.mkdirSync(path.join(root, "raw-sources/_archive"), { recursive: true });
      fs.mkdirSync(path.join(root, "content/journal"), { recursive: true });
      fs.writeFileSync(path.join(root, "raw-sources/new.md"), "raw");
      fs.writeFileSync(path.join(root, "raw-sources/_archive/old.md"), "raw");
      fs.writeFileSync(path.join(root, "raw-sources/unlinked.md"), "raw");
      const mdx = (raw) => `---\ntitle: "t"\nraw_source: "${raw}"\n---\n\n본문\n`;
      fs.writeFileSync(path.join(root, "content/journal/a.mdx"), mdx("raw-sources/new.md"));
      fs.writeFileSync(path.join(root, "content/journal/b.mdx"), mdx("raw-sources/old.md"));

      const script = path.resolve(__dirname, "../raw-archive.mjs");
      execFileSync(process.execPath, [script], { cwd: root, stdio: "pipe" });

      expect(fs.existsSync(path.join(root, "raw-sources/_archive/new.md"))).toBe(true);
      expect(fs.existsSync(path.join(root, "raw-sources/new.md"))).toBe(false);
      expect(fs.existsSync(path.join(root, "raw-sources/unlinked.md"))).toBe(true);
      expect(fs.readFileSync(path.join(root, "content/journal/a.mdx"), "utf-8")).toBe(mdx("raw-sources/_archive/new.md"));
      expect(fs.readFileSync(path.join(root, "content/journal/b.mdx"), "utf-8")).toBe(mdx("raw-sources/_archive/old.md"));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
