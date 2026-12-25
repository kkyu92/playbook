#!/usr/bin/env node
/**
 * 워커 lesson 유입이 평소보다 오래 멈춘 것을 찾아 이슈로 알린다 (silent-skip-tracker.yml 이 매일 실행).
 *
 *   node scripts/find-silent-inflow.mjs            — 이슈 생성
 *   node scripts/find-silent-inflow.mjs --dry-run  — 찾은 것만 출력
 *
 * 데이터: raw-sources/_archive/*.md 앞머리 (auto-ingest 가 받은 dispatch 를 날짜·워커·종류와 함께 남긴다).
 * 기준: scripts/lib/lesson-inflow.mjs findSilentSources.
 */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { checkArgs } from "./lib/cli-args.mjs";
import { findSilentSources, inflowIssueBody, inflowIssueTitle, isInflowReported, lessonDaysBySource, parseRawFrontmatter } from "./lib/lesson-inflow.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/find-silent-inflow.mjs [--dry-run]  (인자가 없으면 이슈를 바로 생성)" });
const dryRun = process.argv.includes("--dry-run");

const dirs = ["raw-sources", "raw-sources/_archive"].map((d) => path.join(process.cwd(), d)).filter((d) => fs.existsSync(d));
const records = dirs.flatMap((dir) =>
  fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      // 앞머리만 필요 — 본문이 긴 파일도 첫 1KB 면 충분하다
      const fd = fs.openSync(path.join(dir, f), "r");
      const buf = Buffer.alloc(1024);
      const n = fs.readSync(fd, buf, 0, 1024, 0);
      fs.closeSync(fd);
      return parseRawFrontmatter(buf.subarray(0, n).toString("utf8"));
    }),
);
if (records.length === 0) {
  // 체크아웃 경로가 틀리면 "멈춘 워커 0" 으로 보이는 게 가장 나쁘다
  console.error("❌ raw-sources 파일이 없습니다 — 저장소 루트에서 실행했는지 확인");
  process.exit(1);
}

const days = lessonDaysBySource(records);
const silent = findSilentSources(days, Date.now());
console.log(`raw ${records.length}개, lesson 보낸 워커 ${days.size}곳 — 유입 멈춤 ${silent.length}곳`);
for (const [source, d] of days) console.log(`  ${source}: 유입일 ${d.length}일, 마지막 ${d.at(-1)}`);

if (silent.length > 0) {
  const issues = JSON.parse(execFileSync("gh", ["issue", "list", "--state", "all", "--label", "hub-self-report", "--limit", "300", "--json", "title,state"], { encoding: "utf8" }));
  for (const s of silent) {
    const title = inflowIssueTitle(s);
    const reported = isInflowReported(s, issues);
    console.log(`  ${title}${reported ? " — 이미 알림 있음" : ""}`);
    if (!reported && !dryRun) execFileSync("gh", ["issue", "create", "--title", title, "--label", "hub-self-report", "--body", inflowIssueBody(s)]);
  }
}
