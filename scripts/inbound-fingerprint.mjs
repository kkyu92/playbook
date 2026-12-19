#!/usr/bin/env node
// auto-ingest.yml 이 호출하는 thin CLI (cycle 1806). 로직은 lib/inbound-fingerprint.mjs.
//
// Usage:
//   node scripts/inbound-fingerprint.mjs norm "<fingerprint>"          → 정규화된 태그 출력
//   gh issue list --json number,title,body,createdAt \
//     | node scripts/inbound-fingerprint.mjs match "<fingerprint>" "<tag>"  → 이슈 번호 또는 빈 출력

import fs from "fs";
import { normalizeFingerprint, findOpenIssue } from "./lib/inbound-fingerprint.mjs";

const [cmd, fingerprint = "", tag = ""] = process.argv.slice(2);

if (cmd === "norm") {
  process.stdout.write(normalizeFingerprint(fingerprint));
} else if (cmd === "match") {
  const issues = JSON.parse(fs.readFileSync(0, "utf-8") || "[]");
  const n = findOpenIssue(issues, { fingerprint, tag });
  if (n != null) process.stdout.write(String(n));
} else {
  console.error("usage: inbound-fingerprint.mjs norm <fp> | match <fp> <tag> < issues.json");
  process.exit(2);
}
