import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// cycle 1833: 사이클이 쓴 글 139편의 frontmatter source 가 explore-idea·harness-engineering 등 schema enum 밖이었다.
// lint 는 status 만 enum 대조해 통과 → 대시보드 Source Mix·Growth 에서 128편 누락, admin 편집 safeParse 400.
// 실제 schema.ts 를 복사한 임시 저장소에서 lint-content --strict 를 돌려 status·source 둘 다 잡는지 확인한다.
const REPO = process.cwd();
const LINT = path.join(REPO, "scripts", "lint-content.mjs");

function entry(slug, other, extra) {
  return `---
title: ${slug}
category: agents
date: "2026-12-01"
tags: [x]
description: d
connections: [agents/${other}]
${extra}
---
본문 [링크](/wiki/agents/${other})
`;
}

function lint(dir, files) {
  fs.rmSync(path.join(dir, "content"), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "content", "agents"), { recursive: true });
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, "content", "agents", `${name}.mdx`), body);
  return spawnSync("node", [LINT, "--strict"], { cwd: dir, encoding: "utf-8" });
}

describe("lint-content — frontmatter enum 검사 (status/source)", () => {
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-enum-"));
    fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
    fs.copyFileSync(path.join(REPO, "src", "lib", "schema.ts"), path.join(dir, "src", "lib", "schema.ts"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("정상 값이면 통과", () => {
    const r = lint(dir, {
      a: entry("a", "b", "status: complete\nsource: scout"),
      b: entry("b", "a", "status: draft"),
    });
    expect(r.stdout).toContain("Invalid Enum:        0건");
    expect(r.status).toBe(0);
  });

  it("source 가 enum 밖이면 strict 실패", () => {
    const r = lint(dir, {
      a: entry("a", "b", "status: complete\nsource: explore-idea"),
      b: entry("b", "a", "status: complete\nsource: manual"),
    });
    expect(r.stdout).toContain("agents/a — source: explore-idea (허용: scout/gap-pull/manual)");
    expect(r.status).toBe(1);
  });

  it("status 가 enum 밖이면 strict 실패 (기존 검사 유지)", () => {
    const r = lint(dir, {
      a: entry("a", "b", "status: published"),
      b: entry("b", "a", "status: complete"),
    });
    expect(r.stdout).toContain("agents/a — status: published");
    expect(r.status).toBe(1);
  });

  // cycle 1925: type 은 lint·validate·manifest 셋 다 검사하지 않아 `type: blah` 가 통과했다
  it("type 이 enum 밖이면 strict 실패", () => {
    const r = lint(dir, {
      a: entry("a", "b", "status: complete\ntype: blah"),
      b: entry("b", "a", "status: complete\ntype: til"),
    });
    expect(r.stdout).toContain("agents/a — type: blah (허용: entry/til)");
    expect(r.stdout).not.toContain("agents/b — type");
    expect(r.status).toBe(1);
  });

  // cycle 1925: frontmatter 만 있는 글이 모든 검사를 통과해 빈 페이지로 나갔다
  it("본문이 비었거나 헤딩뿐이면 strict 실패", () => {
    const head = (slug, other) => entry(slug, other, "status: complete").split("---\n본문")[0] + "---\n";
    const r = lint(dir, {
      a: head("a", "b"),
      b: head("b", "a") + "\n## 제목만\n\n",
      c: entry("c", "a", "status: complete"),
    });
    expect(r.stdout).toContain("agents/a — 본문 비어 있음");
    expect(r.stdout).toContain("agents/b — 본문 비어 있음");
    expect(r.stdout).not.toContain("agents/c — 본문 비어 있음");
    expect(r.status).toBe(1);
  });
});
