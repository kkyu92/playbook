#!/usr/bin/env node
/**
 * 워커에서 온 실패 이슈 중 실제로 복구된 것을 닫는다 (incident-auto-close.yml 이 매일 실행).
 *
 *   node scripts/close-recovered-incidents.mjs            — 이슈 닫기
 *   node scripts/close-recovered-incidents.mjs --dry-run  — 판정만 출력
 *
 * 배경: 이전에는 이슈에 적힌 커밋이 워커 main 에 있으면 "수정 머지됨" 으로 보고 닫았다. 그 커밋은 실패한
 * 커밋이라 늘 main 에 있고, 커밋이 없는 이슈(health-alert 등)는 복구돼도 닫히지 않았다 (cycle 1770).
 */
import { execFileSync } from "child_process";
import { FAILED } from "./lib/failing-workflows.mjs";
import { judgeRecovery, parseTarget } from "./lib/incident-recovery.mjs";
import { checkArgs } from "./lib/cli-args.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/close-recovered-incidents.mjs [--dry-run]  (인자가 없으면 이슈를 바로 닫음)" });

const HUB = "kkyu92/playbook";
const GRACE_DAYS = 3; // 이전 워크플로 값 유지. 하루 1회 도는 작업이면 성공이 3번 쌓이는 기간
const dryRun = process.argv.includes("--dry-run");
const now = Date.now();

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const api = (path) => JSON.parse(gh("api", path));

function branchExists(repo, branch) {
  try {
    api(`repos/${repo}/branches/${encodeURIComponent(branch)}`);
    return true;
  } catch (e) {
    if (/HTTP 404/.test(e.stderr ?? "")) return false;
    throw e;
  }
}

const toRun = (r) => ({ conclusion: r.conclusion, at: r.run_started_at, url: r.html_url });

function judgeRun({ repo, runId }, createdAt) {
  const origin = api(`repos/${repo}/actions/runs/${runId}`);
  // 감시 작업처럼 성공으로 끝나면서 문제를 알리는 실행은 이후 성공이 복구를 뜻하지 않는다.
  if (!FAILED.has(origin.conclusion) && origin.run_attempt === 1) {
    return { recovered: false, reason: `알린 실행이 실패가 아님 (${origin.conclusion}) — 사람이 판단` };
  }
  const base = `repos/${repo}/actions/workflows/${origin.workflow_id}/runs?status=completed&branch=${encodeURIComponent(origin.head_branch)}`;
  const since = new Date(now - GRACE_DAYS * 86_400_000).toISOString().slice(0, 19) + "Z";
  const recent = JSON.parse(gh("api", "--paginate", "--slurp", `${base}&per_page=100&created=${encodeURIComponent(`>=${since}`)}`));
  // 주 1회 작업은 최근 3일 실행이 없으므로 기간과 무관한 최신 실행도 함께 본다.
  const runs = [...recent, api(`${base}&per_page=20`)].flatMap((p) => p.workflow_runs).map(toRun);
  const verdict = judgeRecovery(runs, createdAt, now, GRACE_DAYS);
  if (!verdict.recovered && Date.parse(createdAt) < now - GRACE_DAYS * 86_400_000 && !branchExists(repo, origin.head_branch)) {
    return { recovered: true, reason: `브랜치 ${origin.head_branch} 가 삭제됨` };
  }
  return verdict;
}

function judgeDeploy({ repo }, createdAt) {
  const deployments = api(`repos/${repo}/deployments?environment=Production&per_page=10`);
  const runs = deployments.map((d) => {
    const state = api(`repos/${repo}/deployments/${d.id}/statuses?per_page=1`)[0]?.state;
    // 새 배포가 성공하면 이전 성공 배포는 inactive 로 바뀐다.
    const conclusion = state === "inactive" ? "success" : state === "error" ? "failure" : state;
    return { conclusion, at: d.created_at };
  });
  return judgeRecovery(runs, createdAt, now, GRACE_DAYS);
}

const issues = JSON.parse(gh("issue", "list", "--repo", HUB, "--state", "open", "--label", "inbound", "--limit", "500", "--json", "number,title,body,createdAt"));
let checked = 0;
let closed = 0;
let errors = 0;

for (const issue of issues) {
  const target = parseTarget(issue.body);
  if (!target) {
    console.log(`#${issue.number} 유지 — 확인할 실행이나 배포가 없음`);
    continue;
  }
  checked++;
  try {
    const v = target.kind === "run" ? judgeRun(target, issue.createdAt) : judgeDeploy(target, issue.createdAt);
    console.log(`#${issue.number} ${v.recovered ? "닫기" : "유지"} — ${v.reason}`);
    if (!v.recovered) continue;
    closed++;
    if (dryRun) continue;
    gh("issue", "close", String(issue.number), "--repo", HUB, "--comment", `복구 확인 — ${v.reason}${v.url ? `\n${v.url}` : ""}\n\n자동: incident-auto-close.yml`);
  } catch (e) {
    errors++;
    console.log(`::warning::#${issue.number} 확인 실패 — ${(e.stderr || e.message).trim().split("\n")[0]}`);
  }
}

console.log(`이슈 ${issues.length}개 중 ${checked}개 확인 — ${dryRun ? "닫을 것" : "닫음"} ${closed}개, 확인 실패 ${errors}개`);
// 전부 확인 실패면 토큰·권한 문제다. 성공으로 끝내면 아무도 모른다.
if (errors > 0 && errors === checked) process.exit(1);
