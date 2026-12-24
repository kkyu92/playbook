// 워크플로 머리말의 "cron 은 cloudflare-worker/ 가 <언제> dispatch" 설명이 실제 decideJobs 와 맞는지 본다.
// cycle 1909: category-rebalance 가 "매월1일 KST 06:00" 이라 적혀 있었지만 UTC 1일 21:00 = KST 2일 06:00 에 돌았다.
// 설명이 틀리면 사람이 "왜 1일에 안 돌았지" 를 실패로 오인하거나, 날짜 기준 로직을 잘못 짠다.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { decideJobs } from "../../cloudflare-worker/src/worker.ts";

const WF_DIR = path.join(process.cwd(), ".github/workflows");
const ENV = { GH_REPO: "kkyu92/playbook", GH_DISPATCH_PAT: "x", GH_REPO_SILVER: "kkyu92/silver-autopilot", GH_DISPATCH_PAT_SILVER: "x" };
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const KST = 9 * 3600 * 1000;

// "매주 금요일 UTC 21:00 (토요일 KST 06:00)" → KST 앞쪽에서 가장 가까운 주기 표현을 쓴다
export function parseClaim(text) {
  const m = text.match(/KST\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const before = text.slice(0, m.index);
  const hour = Number(m[1]);
  const cands = [];
  for (const x of before.matchAll(/매일/g)) cands.push({ i: x.index, kind: "daily" });
  for (const x of before.matchAll(/매월\s*(\d+)일/g)) cands.push({ i: x.index, kind: "monthly", date: Number(x[1]) });
  for (const x of before.matchAll(/([일월화수목금토])요일/g)) cands.push({ i: x.index, kind: "weekly", day: DAYS.indexOf(x[1]) });
  if (!cands.length) return null;
  const last = cands.sort((a, b) => a.i - b.i).at(-1);
  return { ...last, hour };
}

// 실제로 dispatch 되는 KST 시각들 (2026-01-01 ~ 2026-04-30, 매시 정각)
function fires(workflow) {
  const out = [];
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2026, 4, 1); t += 3600 * 1000) {
    if (decideJobs(t, ENV).some((j) => j.repo === ENV.GH_REPO && j.workflow === workflow)) {
      const k = new Date(t + KST);
      out.push({ hour: k.getUTCHours(), day: k.getUTCDay(), date: k.getUTCDate() });
    }
  }
  return out;
}

const claims = fs
  .readdirSync(WF_DIR)
  .filter((f) => f.endsWith(".yml"))
  .map((f) => {
    const src = fs.readFileSync(path.join(WF_DIR, f), "utf8");
    const line = src.split("\n").find((l) => /cloudflare-worker\/\s*가\s.*dispatch/.test(l));
    return { f, line };
  })
  .filter((c) => c.line);

describe("cloudflare-worker 스케줄 설명", () => {
  it("parseClaim 은 괄호 안 KST 요일을 고른다", () => {
    expect(parseClaim("cron 은 cloudflare-worker/ 가 매주 금요일 UTC 21:00 (토요일 KST 06:00) dispatch")).toMatchObject({ kind: "weekly", day: 6, hour: 6 });
    expect(parseClaim("매월1일 KST 06:00")).toMatchObject({ kind: "monthly", date: 1, hour: 6 });
  });

  it("설명이 있는 워크플로가 실제로 존재한다 (검사가 빈 목록으로 통과하지 않게)", () => {
    expect(claims.length).toBeGreaterThanOrEqual(8);
  });

  for (const { f, line } of claims) {
    it(`${f}: "${line.trim().slice(0, 70)}" 가 decideJobs 와 맞다`, () => {
      const c = parseClaim(line);
      expect(c, "KST 시각과 주기(매일/X요일/매월N일)를 적을 것").not.toBeNull();
      const got = fires(f);
      expect(got.length, "decideJobs 가 이 워크플로를 dispatch 하지 않는다").toBeGreaterThan(0);
      for (const g of got) {
        expect(g.hour).toBe(c.hour);
        if (c.kind === "weekly") expect(DAYS[g.day] + "요일").toBe(DAYS[c.day] + "요일");
        if (c.kind === "monthly") expect(`${g.date}일`).toBe(`${c.date}일`);
      }
      if (c.kind === "daily") expect(got.length).toBeGreaterThanOrEqual(119);
    });
  }

  it("decideJobs 가 dispatch 하는 허브 워크플로는 모두 설명을 갖는다", () => {
    const mapped = new Set();
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2026, 4, 1); t += 3600 * 1000)
      for (const j of decideJobs(t, ENV)) if (j.repo === ENV.GH_REPO) mapped.add(j.workflow);
    expect([...mapped].filter((w) => !claims.some((c) => c.f === w))).toEqual([]);
  });
});
