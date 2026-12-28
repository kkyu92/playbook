import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { DRAFT_MARKER, findDraftEntries, findUnreferencedRootRaws, readRootRaws } from "../lib/unprocessed-raws.mjs";

const raw = (fm, body = "본문") => `---\n${fm}\n---\n\n${body}\n`;

describe("findUnreferencedRootRaws", () => {
  const files = [
    { name: "20261229-foo-abc.md", text: raw('source: "x"') },
    { name: "20261229-bar-def.md", text: raw('source: "x"') },
    { name: "20261229-t-1.md", text: raw('intent: "test"') },
    { name: "20261229-i-1.md", text: raw("payload_type: incident") },
    { name: "_README.md", text: "x" },
    { name: "note.txt", text: "x" },
  ];

  it("content 어디에도 이름이 없는 raw 만, test/debug·incident·_ 파일은 제외", () => {
    const content = 'raw_source: "raw-sources/20261229-bar-def.md"';
    expect(findUnreferencedRootRaws(files, content)).toEqual(["20261229-foo-abc.md"]);
  });

  it("_archive/ 의 같은 이름 raw 를 가리키는 글은 루트 raw 의 참조가 아니다 (cycle 1987)", () => {
    const content = 'raw_source: "raw-sources/_archive/20261229-foo-abc.md"\nraw_source: "raw-sources/_archive/20261229-bar-def.md"';
    expect(findUnreferencedRootRaws(files, content)).toEqual(["20261229-foo-abc.md", "20261229-bar-def.md"]);
    expect(findUnreferencedRootRaws(files, `${content}\nraw_source: "raw-sources/20261229-foo-abc.md"`)).toEqual(["20261229-bar-def.md"]);
  });

  it("모두 참조되면 빈 목록", () => {
    expect(findUnreferencedRootRaws(files, "20261229-foo-abc 20261229-bar-def")).toEqual([]);
  });
});

describe("findDraftEntries", () => {
  it("auto-ingest 초안 표시가 남은 글만", () => {
    const out = findDraftEntries([
      { file: "a.mdx", text: `## 분석\n\n${DRAFT_MARKER} 또는 다음 세션에서 /ingest 로 보강_` },
      { file: "b.mdx", text: "## 분석\n\n보강됨" },
    ]);
    expect(out).toEqual(["a.mdx"]);
  });

  it("표시 문구가 auto-ingest.yml 이 실제로 쓰는 문구와 같다", () => {
    const yml = fs.readFileSync(".github/workflows/auto-ingest.yml", "utf-8");
    expect(yml).toContain(DRAFT_MARKER);
  });
});

describe("readRootRaws", () => {
  it("raw-sources/ 바로 아래 파일만 읽고 _archive 폴더는 건너뛴다", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "unprocessed-raws-"));
    try {
      fs.mkdirSync(path.join(root, "raw-sources/_archive"), { recursive: true });
      fs.writeFileSync(path.join(root, "raw-sources/20261229-a.md"), "a");
      fs.writeFileSync(path.join(root, "raw-sources/_archive/20261229-b.md"), "b");
      expect(readRootRaws(root).map((f) => f.name)).toEqual(["20261229-a.md"]);
      expect(readRootRaws(path.join(root, "none"))).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("CLI", () => {
  it("실제 저장소에서 저널 초안 092~095 가 들어온 커밋 이후를 보면 그 초안을 찾는다", () => {
    const added = execFileSync("git", ["log", "--diff-filter=A", "--format=%H", "-1", "--", "content/journal/playbook-journal-092-*"], { encoding: "utf-8" }).trim();
    if (!added) return; // 얕은 clone
    const out = execFileSync("node", ["scripts/unprocessed-raws.mjs", "--since", `${added}~1`], { encoding: "utf-8" });
    expect(out).toMatch(/playbook-journal-092-/);
    expect(out).toMatch(/^unprocessed=[1-9]/m);
  });

  it("--since 값이 없으면 exit 1", () => {
    expect(() => execFileSync("node", ["scripts/unprocessed-raws.mjs", "--since"], { stdio: "pipe" })).toThrow();
  });
});
