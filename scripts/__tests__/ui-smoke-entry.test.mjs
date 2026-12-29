import { afterAll, describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { normalizeEntryPath, resolveEntry } from "../lib/ui-smoke-entry.mjs";

describe("normalizeEntryPath", () => {
  it.each(["/wiki/a/b", "wiki/a/b", "a/b", "/a/b/", " wiki/a/b/ "])("%s → /wiki/a/b", (v) => {
    expect(normalizeEntryPath(v).path).toBe("/wiki/a/b");
  });
  it.each(["", "b", "wiki/b", "a/b/c", undefined])("잘못된 형태 %s 는 error", (v) => {
    expect(normalizeEntryPath(v).error).toMatch(/<category>\/<slug>/);
  });
});

describe("resolveEntry", () => {
  const dir = mkdtempSync(join(tmpdir(), "ui-smoke-entry-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "c"));
  const fm = (status, body) => `---\ntitle: t\nstatus: ${status}\n---\n\n${body}\n`;
  writeFileSync(join(dir, "c", "ok.mdx"), fm("draft", "```mermaid\ngraph TD\nA-->B\n```"));
  writeFileSync(join(dir, "c", "old.mdx"), fm("archived", "```mermaid\ngraph TD\nA-->B\n```"));
  writeFileSync(join(dir, "c", "plain.mdx"), fm("draft", "본문만"));

  it("앞 슬래시 없이도 실제 글이면 통과", () => {
    expect(resolveEntry("wiki/c/ok", dir).path).toBe("/wiki/c/ok");
  });
  it("없는 글은 error", () => expect(resolveEntry("c/none", dir).error).toMatch(/글이 없습니다/));
  it("보관된 글은 error", () => expect(resolveEntry("c/old", dir).error).toMatch(/보관된 글/));
  it("Mermaid 없는 글은 error", () => expect(resolveEntry("c/plain", dir).error).toMatch(/Mermaid/));
  it("실제 기본 대상 글은 통과", () => {
    const r = resolveEntry("prompt-engineering/llm-prompt-caching-cost-optimization-patterns", join(import.meta.dirname, "..", "..", "content"));
    expect(r.error).toBeUndefined();
  });
});
