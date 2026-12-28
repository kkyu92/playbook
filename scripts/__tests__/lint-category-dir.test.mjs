import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// cycle 1840: 주간 리포트 생성기가 category: harness-engineering 을 하드코딩해 content/reports/week-* 33편이
// Harness Engineering 목록·사이드바·이전/다음 글에 섞였다. lint 는 폴더와 category 를 대조하지 않아 통과.
// 임시 저장소에서 lint-content --strict 를 돌려 불일치를 잡는지, journal(시리즈 폴더)은 건너뛰는지 확인한다.
const REPO = process.cwd();
const LINT = path.join(REPO, "scripts", "lint-content.mjs");

function entry(slug, category, other) {
  return `---
title: "${slug}"
category: ${category}
date: "2026-12-01"
tags: [x]
description: d
status: complete
connections: [${other}]
---
본문 [링크](/wiki/${other})
`;
}

function lint(dir, files) {
  fs.rmSync(path.join(dir, "content"), { recursive: true, force: true });
  for (const [slug, body] of Object.entries(files)) {
    const file = path.join(dir, "content", `${slug}.mdx`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
  return spawnSync("node", [LINT, "--strict"], { cwd: dir, encoding: "utf-8" });
}

describe("lint-content — category 와 폴더 대조", () => {
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-catdir-"));
    fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
    fs.copyFileSync(path.join(REPO, "src", "lib", "schema.ts"), path.join(dir, "src", "lib", "schema.ts"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("폴더와 category 가 같으면 통과 (journal 시리즈 폴더는 대조 대상 아님)", () => {
    const r = lint(dir, {
      "reports/week-2026-52": entry("week-2026-52", "reports", "agents/a"),
      "agents/a": entry("a", "agents", "reports/week-2026-52"),
      // 실제 저널처럼 series 포함 — 없으면 cycle 1984 의 저널 폴더 ↔ series 검사에 걸린다
      "journal/001": entry("001", "harness-engineering", "agents/a").replace("status: complete", "status: complete\nseries: playbook-journal"),
    });
    expect(r.stdout).toContain("Category≠Folder:     0건");
    expect(r.status).toBe(0);
  });

  it("reports 폴더 글의 category 가 harness-engineering 이면 strict 실패", () => {
    const r = lint(dir, {
      "reports/week-2026-52": entry("week-2026-52", "harness-engineering", "agents/a"),
      "agents/a": entry("a", "agents", "reports/week-2026-52"),
    });
    expect(r.stdout).toContain("reports/week-2026-52 — category: harness-engineering (폴더: reports)");
    expect(r.stderr).toContain("category-dir=1");
    expect(r.status).toBe(1);
  });

  // cycle 1842: scout enum 에 reports 가 있어 지식 글 초안이 reports/ 에 저장됨 → 본문 중복 비교·연결 후보에서 빠짐.
  it("reports/ 의 생성기 글(gap-pull·scout)은 Knowledge in Reports 경고, 주간 리포트·보관 글은 제외", () => {
    const withSource = (slug, source, status = "complete") =>
      entry(slug, "reports", "agents/a").replace("status: complete", `status: ${status}\nsource: ${source}`);
    const r = lint(dir, {
      "reports/week-2026-52": withSource("week-2026-52", "manual"),
      "reports/scouted": withSource("scouted", "scout", "draft"),
      "reports/gap": withSource("gap", "gap-pull", "draft"),
      "reports/old-gap": withSource("old-gap", "gap-pull", "archived"),
      "agents/a": entry("a", "agents", "reports/week-2026-52"),
    });
    expect(r.stdout).toContain("Knowledge in Reports: 2건");
    expect(r.stdout).toContain("reports/scouted — source: scout");
    expect(r.stdout).toContain("reports/gap — source: gap-pull");
    expect(r.stdout).not.toContain("reports/old-gap — source");
    expect(r.stdout).not.toContain("reports/week-2026-52 — source");
  });
});
