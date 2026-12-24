/**
 * scripts/lib/content-chunks.mjs — frontmatter title 없는 글의 제목 (cycle 1899).
 * 예전엔 파일명이 제목이 돼 검색 양쪽 (키워드 제목 가중치, 임베딩 제목 접두) 이 한국어 제목을 못 봤다.
 */
import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { deriveTitle, collectChunks } from "../lib/content-chunks.mjs";

describe("deriveTitle", () => {
  it("frontmatter title 우선", () => {
    expect(deriveTitle({ title: "앞 제목" }, "# 본문 제목\n", "file-name")).toBe("앞 제목");
  });

  it("title 없으면 첫 H1, [카테고리] 표기 제거", () => {
    const body = "# [ci-github-actions] 월간 점검이 실패했는데 아무도 모름\n\n## 문제\n";
    expect(deriveTitle({}, body, "2026-12-17-monthly")).toBe("월간 점검이 실패했는데 아무도 모름");
  });

  it("H2 만 있으면 파일명", () => {
    expect(deriveTitle({}, "## 문제\n본문", "file-name")).toBe("file-name");
  });

  it("H1 이 코드 펜스 주석보다 앞이면 H1", () => {
    expect(deriveTitle({}, "# Retro — 2026-05-08\n```sh\n# comment\n```", "x")).toBe("Retro — 2026-05-08");
  });
});

describe("collectChunks — solution 제목", () => {
  it("frontmatter 없는 solution 청크의 title 이 H1", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "chunks-"));
    const dir = path.join(root, "docs/solutions/mdx");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "2026-01-01-sample.md"),
      "# [mdx] 비교 연산자 꺾쇠가 태그로 해석됨\n\n## 문제\n" + "본문 ".repeat(60),
    );
    const { chunks } = collectChunks(root);
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) expect(c.title).toBe("비교 연산자 꺾쇠가 태그로 해석됨");
    fs.rmSync(root, { recursive: true, force: true });
  });
});
