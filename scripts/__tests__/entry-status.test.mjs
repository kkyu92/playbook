import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isArchived, isArchivedStatus, ARCHIVED_STATUS } from "../lib/entry-status.mjs";
import { isArchived as gIsArchived } from "../lib/wiki-grave.mjs";
import { isArchived as lIsArchived } from "../lib/archived-links.mjs";

describe("entry-status", () => {
  it("status 값 판정", () => {
    expect(isArchivedStatus(ARCHIVED_STATUS)).toBe(true);
    expect(isArchivedStatus("complete")).toBe(false);
    expect(isArchivedStatus(undefined)).toBe(false);
  });
  it("entry 판정 — frontmatter 없음/entry 없음은 false", () => {
    expect(isArchived({ frontmatter: { status: "archived" } })).toBe(true);
    expect(isArchived({ frontmatter: { status: "draft" } })).toBe(false);
    expect(isArchived({})).toBe(false);
    expect(isArchived(undefined)).toBe(false);
  });
  it("기존 모듈 re-export 가 같은 정의를 가리킴", () => {
    expect(gIsArchived).toBe(isArchived);
    expect(lIsArchived).toBe(isArchived);
  });
});

// 보관 판정을 한 곳에 모은 뒤(cycle 1645)에도 1841·1844·1845 수정이 문자열 비교를 5곳에 다시 넣었다 (cycle 1868).
// 새 소비자가 정의를 복사하지 않도록, scripts 안에서 "archived" 를 직접 비교하는 줄을 막는다.
const INLINE_ARCHIVED = /status\s*[!=]==?\s*["']archived["']|["']archived["']\s*[!=]==?\s*[\w.?]*status/;

function listScripts(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return d.name === "__tests__" || d.name === "node_modules" ? [] : listScripts(p);
    return /\.(mjs|js)$/.test(d.name) ? [p] : [];
  });
}

describe("entry-status 단일 정의 가드", () => {
  it("정규식이 직접 비교를 잡는다 (깨진 입력)", () => {
    expect(INLINE_ARCHIVED.test('if (data.status === "archived") return null;')).toBe(true);
    expect(INLINE_ARCHIVED.test(".filter((e) => e.frontmatter?.status !== 'archived')")).toBe(true);
    expect(INLINE_ARCHIVED.test('if ("archived" === fm.status) x();')).toBe(true);
    expect(INLINE_ARCHIVED.test("if (isArchivedStatus(data.status)) return null;")).toBe(false);
    expect(INLINE_ARCHIVED.test('// status: archived 제외 — 설명 주석')).toBe(false);
  });
  it("scripts 안에서 entry-status.mjs 외에 archived 를 직접 비교하지 않는다", () => {
    const root = join(import.meta.dirname, "..");
    const hits = listScripts(root)
      .filter((f) => !f.endsWith(join("lib", "entry-status.mjs")))
      .flatMap((f) =>
        readFileSync(f, "utf-8")
          .split("\n")
          .map((line, i) => [line, i + 1])
          .filter(([line]) => INLINE_ARCHIVED.test(line))
          .map(([line, n]) => `${f.slice(root.length + 1)}:${n} ${line.trim()}`),
      );
    expect(hits, "scripts/lib/entry-status.mjs 의 isArchived/isArchivedStatus 를 쓸 것").toEqual([]);
  });
});
