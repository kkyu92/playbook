#!/usr/bin/env node
/**
 * 워커 저장소의 "Lesson pending" reminder 중 허브 incident 가 이미 닫힌 것을 닫는다.
 * incident-followup.yml 이 새 reminder 를 만들기 전에 실행 — 남은 reminder 가 같은 fp 의 새 reminder 를 막지 않게.
 *
 *   node scripts/close-stale-reminders.mjs            — 닫기
 *   node scripts/close-stale-reminders.mjs --dry-run  — 판정만 출력
 *
 * 토큰: 워커 저장소 이슈 쓰기 권한이 필요 (GH_PAT). 저장소 하나가 실패해도 나머지는 계속.
 */
import { execFileSync } from "child_process";
import fs from "node:fs";
import { findStaleReminders } from "./lib/incident-correlation.mjs";
import { checkArgs } from "./lib/cli-args.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/close-stale-reminders.mjs [--dry-run]" });

const HUB = "kkyu92/playbook";
const dryRun = process.argv.includes("--dry-run");
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const config = JSON.parse(fs.readFileSync(new URL("../workers.config.json", import.meta.url), "utf8"));
const repos = Object.values(config.workers).map((w) => w.repo);

const stateCache = new Map();
const hubState = (n) => {
  if (!stateCache.has(n)) {
    try {
      stateCache.set(n, JSON.parse(gh("issue", "view", String(n), "--repo", HUB, "--json", "state")).state);
    } catch {
      stateCache.set(n, null);
    }
  }
  return stateCache.get(n);
};

let closed = 0;
let errors = 0;
for (const repo of repos) {
  let reminders;
  try {
    reminders = JSON.parse(gh("issue", "list", "--repo", repo, "--state", "open", "--label", "lesson-pending", "--limit", "200", "--json", "number,body"));
  } catch (e) {
    errors++;
    console.log(`::warning::${repo} reminder 조회 실패 — ${(e.stderr || e.message).trim().split("\n")[0]}`);
    continue;
  }
  for (const { number, hubIssue } of findStaleReminders(reminders, hubState)) {
    console.log(`${repo}#${number} 닫기 — 허브 #${hubIssue} 가 닫힘`);
    if (dryRun) { closed++; continue; }
    try {
      gh("issue", "close", String(number), "--repo", repo, "--reason", "not planned", "--comment",
        `허브 incident https://github.com/${HUB}/issues/${hubIssue} 가 닫혀 이 reminder 도 닫습니다.\n\n자동: incident-followup.yml (close-stale-reminders)`);
      closed++;
    } catch (e) {
      errors++;
      console.log(`::warning::${repo}#${number} 닫기 실패 — ${(e.stderr || e.message).trim().split("\n")[0]}`);
    }
  }
}
console.log(`저장소 ${repos.length}개 — ${dryRun ? "닫을" : "닫은"} reminder ${closed}개, 실패 ${errors}개`);
