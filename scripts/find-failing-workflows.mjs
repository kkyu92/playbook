#!/usr/bin/env node
/**
 * 실패한 채 방치됐거나, 실행이 멈췄거나, job 을 계속 건너뛰는 워크플로를 찾아 이슈로 알린다 (silent-skip-tracker.yml 이 매일 실행).
 *
 *   node scripts/find-failing-workflows.mjs            — 이슈 생성
 *   node scripts/find-failing-workflows.mjs --dry-run  — 찾은 것만 출력
 *
 * 배경: category-rebalance 가 2026-11·12월 연속 실패했지만 감시 목록에 없어 45일간 몰랐다 (cycle 1755).
 * 그래서 목록을 따로 두지 않고 활성 워크플로 전부를 본다.
 */
import { execFileSync } from "child_process";
import path from "path";
import { FAILED, failureStreak, findAlwaysSkipped, findStalled, findUnrecovered, isReported, issueTitle, skippedReport, stalledReport } from "./lib/failing-workflows.mjs";
import { checkArgs } from "./lib/cli-args.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/find-failing-workflows.mjs [--dry-run]  (인자가 없으면 이슈를 바로 생성)" });

// 이 검사가 하루 1회라 24시간이면 다음 검사까지 스스로 복구할 시간을 준다.
const GRACE_HOURS = 24;
const RUN_LIMIT = 20; // gh 기본값. 더 자주 도는 작업은 findUnrecovered 가 따로 판단한다
const dryRun = process.argv.includes("--dry-run");

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const ghJson = (...args) => JSON.parse(gh(...args));

// PR 브랜치의 CI 실패는 그 PR 에서 다루므로 main 만 본다.
const workflows = ghJson("workflow", "list", "--limit", "100", "--json", "name,path,state")
  .filter((w) => w.state === "active" && w.path.startsWith(".github/workflows/"))
  .map((w) => {
    const file = path.basename(w.path);
    const runs = ghJson(
      "run", "list", "--workflow", file, "--branch", "main", "--limit", String(RUN_LIMIT),
      "--json", "conclusion,createdAt,databaseId,event,url",
    );
    // 성공 이후 이어진 실패 중 최신 실행만 job 수를 본다 (실행 1건당 API 1회). 0개면 파일 오류라 findUnrecovered 가 바로 잡는다.
    // 예전 별도 검사(최근 200회 중 시작~갱신 10초 미만 실패 3회)는 10초 안에 끝난 일반 실패도 파일 오류로 셌고,
    // 고친 뒤에도 창에 남은 과거 실패로 이슈를 만들었다 (#2266). updated_at 은 GitHub 가 나중에 바꾸기도 한다
    // (2026-07 파싱 실패 30건이 2026-12-08 에 갱신됨). job 수는 바뀌지 않는다 (cycle 1792).
    // cancelled 는 job 0개여도 파일 오류가 아니라서 (동시 실행 대기 중 밀려남) 조회하지 않는다.
    const latestFailure = failureStreak(runs)[0];
    if (latestFailure && FAILED.has(latestFailure.conclusion)) {
      latestFailure.jobs = Number(gh("api", `repos/{owner}/{repo}/actions/runs/${latestFailure.databaseId}/jobs`, "--jq", ".total_count"));
    }
    return { file, name: w.name, runs };
  });

const failing = findUnrecovered(workflows, Date.now(), GRACE_HOURS, RUN_LIMIT);
const stalled = findStalled(workflows, Date.now(), GRACE_HOURS);
const skipped = findAlwaysSkipped(workflows);
console.log(`워크플로 ${workflows.length}개 확인 — 실패 후 미복구 ${failing.length}개, 실행 멈춤 ${stalled.length}개, 계속 건너뜀 ${skipped.length}개`);

if (failing.length + stalled.length + skipped.length > 0) {
  const issues = ghJson("issue", "list", "--state", "all", "--label", "hub-self-report", "--limit", "300", "--json", "title,state");
  for (const f of failing) {
    const title = issueTitle(f);
    if (isReported(f, issues)) {
      console.log(`  ${f.file}: 이미 알림 있음`);
      continue;
    }
    console.log(`  ${title}`);
    if (dryRun) continue;
    const body = [
      f.latest.url,
      "",
      `${f.name} 이 늦어도 ${f.since} 부터 성공한 적이 없습니다 (최근 실행 중 실패 ${f.count - f.interrupted}회, 중단 ${f.interrupted}회).`,
      ...(f.interrupted > 0
        ? ["", "중단(cancelled)은 대개 job 이 `timeout-minutes` 를 넘긴 것입니다 (실행 화면의 \"exceeded the maximum execution time\"). 러너가 없거나 누가 취소해도 같은 결과로 남습니다."]
        : []),
      ...(f.fileError
        ? ["", "최신 실패는 job 이 0개입니다 — 워크플로 파일 오류(YAML 파싱·잘못된 action 참조 등)라 파일 안의 실패 보고 단계도 돌지 않았습니다. 파일을 고치기 전엔 복구되지 않습니다."]
        : []),
      "",
      `로그: \`gh run view ${f.latest.databaseId} --log-failed\``,
      `고친 뒤 확인: \`gh workflow run ${f.file}\` — 다음 예약 실행이 먼 작업은 직접 돌려 보고 닫기`,
    ].join("\n");
    gh("issue", "create", "--title", title, "--label", "hub-self-report", "--body", body);
  }
  if (stalled.length > 0) {
    const { key, title, body } = stalledReport(stalled);
    const reported = isReported(key, issues);
    console.log(`  ${title}: ${stalled.map((s) => s.file).join(", ")}${reported ? " — 이미 알림 있음" : ""}`);
    if (!reported && !dryRun) gh("issue", "create", "--title", title, "--label", "hub-self-report", "--body", body);
  }
  if (skipped.length > 0) {
    const { key, title, body } = skippedReport(skipped);
    const reported = isReported(key, issues);
    console.log(`  ${title}: ${skipped.map((s) => s.file).join(", ")}${reported ? " — 이미 알림 있음" : ""}`);
    if (!reported && !dryRun) gh("issue", "create", "--title", title, "--label", "hub-self-report", "--body", body);
  }
}
