import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";

// cycle 1974·1975: continue-on-error 는 step 실패만 흡수하고 job timeout-minutes 는 못 막는다.
// "실패해도 계속" 단계가 job 제한을 다 쓰면 뒤 단계(PR 생성·실패 알림)가 통째로 잘린다 —
// notify-workers (태깅 대기 440s > 5분), daily-ingest (Gemini 503 키 3개 × 660s × 호출 6번 > 45분).
// 그래서 continue-on-error 단계는 자기 timeout-minutes 를 갖고, 그 합이 job 제한보다 작아야 한다.
const WORKFLOWS_DIR = path.join(process.cwd(), ".github", "workflows");
const DEFAULT_JOB_TIMEOUT = 360; // GitHub 기본값

export function findUnboundedContinueSteps(doc) {
  const problems = [];
  for (const [jobId, job] of Object.entries(doc?.jobs || {})) {
    const steps = (job.steps || []).filter((s) => s["continue-on-error"] === true);
    if (steps.length === 0) continue;
    const jobLimit = Number(job["timeout-minutes"] ?? DEFAULT_JOB_TIMEOUT);
    let sum = 0;
    for (const s of steps) {
      const t = s["timeout-minutes"];
      if (typeof t !== "number") problems.push(`${jobId}/${s.name || s.id}: timeout-minutes 없음`);
      else sum += t;
    }
    if (sum >= jobLimit) problems.push(`${jobId}: continue-on-error 단계 제한 합 ${sum}분 ≥ job 제한 ${jobLimit}분`);
  }
  return problems;
}

const files = fs.readdirSync(WORKFLOWS_DIR).filter((f) => /\.ya?ml$/.test(f));

describe("continue-on-error 단계의 제한 시간", () => {
  it.each(files)("%s", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(findUnboundedContinueSteps(doc)).toEqual([]);
  });

  it("제한 없는 단계를 잡는다", () => {
    const doc = { jobs: { a: { "timeout-minutes": 5, steps: [{ name: "tag", "continue-on-error": true, run: "x" }] } } };
    expect(findUnboundedContinueSteps(doc)).toEqual(["a/tag: timeout-minutes 없음"]);
  });

  it("단계 제한 합이 job 제한 이상이면 잡는다", () => {
    const doc = {
      jobs: {
        a: {
          "timeout-minutes": 45,
          steps: [
            { name: "s1", "continue-on-error": true, "timeout-minutes": 30 },
            { name: "s2", "continue-on-error": true, "timeout-minutes": 15 },
          ],
        },
      },
    };
    expect(findUnboundedContinueSteps(doc)).toEqual(["a: continue-on-error 단계 제한 합 45분 ≥ job 제한 45분"]);
  });
});
