#!/usr/bin/env node
// rebase 도중 멈춘 충돌 중 기계적으로 풀 수 있는 두 종류만 푼다. 나머지가 하나라도 있으면 아무것도 안 하고 exit 1.
//   1) INDEX.md — 생성 파일. content/ 에서 다시 만든다 (docs/solutions/develop-cycle-hub/2026-06-11-index-md-rebase-conflict-auto-regenerate.md)
//   2) .mdx 에서 양쪽이 frontmatter `connections: [...]` 한 줄만 다르게 바꾼 경우 — 3-way 집합 병합
//      (한쪽이 지운 연결은 지우고, 양쪽이 더한 연결은 모두 남긴다)
// 호출: ~/.develop-cycle-hub/batch-push.sh 의 rebase 루프. 충돌 파일(--diff-filter=U) 밖은 건드리지 않는다.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONN_RE = /^connections: \[(.*)\]$/;
const PLACEHOLDER = "connections: __RESOLVE_REBASE_CONNECTIONS__";

function parseConnections(text) {
  const lines = text.split("\n");
  const idx = lines.findIndex((l) => CONN_RE.test(l));
  if (idx === -1) return null;
  if (lines.findIndex((l, i) => i > idx && CONN_RE.test(l)) !== -1) return null;
  const items = lines[idx]
    .match(CONN_RE)[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  lines[idx] = PLACEHOLDER;
  return { items, masked: lines.join("\n") };
}

export function mergeConnectionSets(base, ours, theirs) {
  const b = new Set(base);
  const t = new Set(theirs);
  const result = ours.filter((c) => !(b.has(c) && !t.has(c)));
  for (const c of theirs) if (!b.has(c) && !result.includes(c)) result.push(c);
  return result;
}

// 세 버전이 connections 한 줄 외에는 git merge-file 로 깨끗이 합쳐질 때만 병합 결과를 돌려준다. 아니면 null.
export function mergeConnectionsConflict(baseText, oursText, theirsText) {
  const parts = [baseText, oursText, theirsText].map(parseConnections);
  if (parts.some((p) => p === null)) return null;
  const [base, ours, theirs] = parts;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "resolve-conn-"));
  try {
    const files = ["ours", "base", "theirs"].map((n) => path.join(dir, n));
    fs.writeFileSync(files[0], ours.masked);
    fs.writeFileSync(files[1], base.masked);
    fs.writeFileSync(files[2], theirs.masked);
    const r = spawnSync("git", ["merge-file", "-p", ...files], { encoding: "utf8" });
    if (r.status !== 0) return null;
    const merged = mergeConnectionSets(base.items, ours.items, theirs.items);
    return r.stdout.replace(PLACEHOLDER, `connections: [${merged.join(", ")}]`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function stage(n, file) {
  try {
    return git(["show", `:${n}:${file}`]);
  } catch {
    return null;
  }
}

function main() {
  const conflicted = git(["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean);
  if (conflicted.length === 0) {
    console.log("충돌 파일 없음");
    return 0;
  }
  const merged = new Map();
  const unresolved = [];
  let regenerateIndex = false;
  for (const file of conflicted) {
    if (file === "INDEX.md") {
      regenerateIndex = true;
      continue;
    }
    const [b, o, t] = [1, 2, 3].map((n) => stage(n, file));
    const out = file.endsWith(".mdx") && b && o && t ? mergeConnectionsConflict(b, o, t) : null;
    if (out === null) unresolved.push(file);
    else merged.set(file, out);
  }
  if (unresolved.length > 0) {
    console.error(`자동 해소 불가: ${unresolved.join(", ")}`);
    return 1;
  }
  for (const [file, text] of merged) {
    fs.writeFileSync(file, text);
    git(["add", "--", file]);
    console.log(`connections 병합: ${file}`);
  }
  if (regenerateIndex) {
    git(["checkout", "--ours", "--", "INDEX.md"]);
    execFileSync("node", ["scripts/generate-content-manifest.mjs"], { stdio: "ignore" });
    git(["add", "--", "INDEX.md"]);
    console.log("INDEX.md 재생성");
  }
  return 0;
}

// 경로 문자열 대신 실제 경로로 비교한다. batch-push.sh 가 복사해 두는 mktemp 폴더(/var/...)는 macOS 에서
// /private/var 링크라, 문자열 비교면 main() 이 안 돌고 exit 0 — 해소 "성공" 인데 충돌이 그대로 남았다 (cycle 1800)
// lib/is-main.mjs 를 import 하지 않는다: batch-push.sh 가 `git show main:<이 파일>` 로 이 파일 하나만 꺼내 실행하므로
// 상대 경로 import 는 ERR_MODULE_NOT_FOUND 로 깨진다 (cycle 1943). 의존성 없는 한 파일로 유지.
const isEntry = (() => {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();
if (isEntry) process.exit(main());
