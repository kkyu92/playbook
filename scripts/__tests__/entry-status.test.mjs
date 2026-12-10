import { describe, it, expect } from "vitest";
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
