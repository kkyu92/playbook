#!/usr/bin/env node
// `/ingest` 무인자 자동 스캔 — 처리할 거리 목록 (cycle 1986)
//
// 사용법:
//   node scripts/unprocessed-raws.mjs                  raw-sources/ 바로 아래의 미참조 raw
//   node scripts/unprocessed-raws.mjs --since ORIG_HEAD  + 그 커밋 이후 새로 들어온 저널 초안 (git pull 직후)
//
// 출력 끝에 `unprocessed=<n>` 한 줄. 목록이 비어도 exit 0.

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { checkArgs } from "./lib/cli-args.mjs";
import { findMdxFiles } from "./lib/fs-helpers.mjs";
import { findDraftEntries, findUnreferencedRootRaws, readRootRaws } from "./lib/unprocessed-raws.mjs";

const USAGE = "node scripts/unprocessed-raws.mjs [--since <git ref>]";
checkArgs({ flags: ["--since"], positional: true, usage: USAGE });

const args = process.argv.slice(2).filter((a) => a !== "--");
const sinceIdx = args.indexOf("--since");
const since = sinceIdx >= 0 ? args[sinceIdx + 1] : null;
if (sinceIdx >= 0 && (!since || since.startsWith("-"))) {
  console.error(`❌ --since 뒤에 git ref 가 필요합니다\n사용: ${USAGE}`);
  process.exit(1);
}

const root = process.cwd();
const contentText = findMdxFiles(path.join(root, "content"))
  .map((f) => fs.readFileSync(f, "utf-8"))
  .join("\n");

const rootRaws = findUnreferencedRootRaws(readRootRaws(root), contentText);
console.log(`📥 raw-sources/ 미참조 raw: ${rootRaws.length}건`);
for (const name of rootRaws) console.log(`  - raw-sources/${name}`);

let drafts = [];
if (since) {
  let added;
  try {
    added = execFileSync("git", ["diff", "--name-only", "--diff-filter=A", since, "HEAD", "--", "content/"], { encoding: "utf-8" })
      .split("\n")
      .filter((f) => f.endsWith(".mdx") && fs.existsSync(f));
  } catch {
    console.error(`❌ git ref 를 읽을 수 없음: ${since}`);
    process.exit(1);
  }
  drafts = findDraftEntries(added.map((file) => ({ file, text: fs.readFileSync(file, "utf-8") })));
  console.log(`📝 ${since} 이후 새로 들어온 저널 초안 (분석·교훈 비어 있음): ${drafts.length}건 / 새 글 ${added.length}편`);
  for (const f of drafts) console.log(`  - ${f}`);
}

console.log(`unprocessed=${rootRaws.length + drafts.length}`);
