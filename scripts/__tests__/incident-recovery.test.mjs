import { describe, expect, it } from "vitest";
import { judgeRecovery, parseTarget } from "../lib/incident-recovery.mjs";

const body = ({ fp = "ci-main-5b865b4", url, original = "" }) =>
  `**Source:** \`kkyu92/moneyballscore\`\n**Fingerprint:** \`${fp}\`\n**Run URL:** ${url}\n\n## 원본\n\n~~~\n${original}\n~~~`;

describe("parseTarget", () => {
  it("Actions 실행 링크를 찾는다", () => {
    expect(parseTarget(body({ url: "https://github.com/kkyu92/moneyballscore/actions/runs/49186288070" }))).toEqual({
      kind: "run", repo: "kkyu92/moneyballscore", runId: "49186288070",
    });
  });
  it("Vercel 배포 실패는 배포로 확인한다", () => {
    expect(parseTarget(body({ fp: "vercel-deploy-29717e2", url: "https://x.vercel.app" }))).toEqual({ kind: "deploy", repo: "kkyu92/moneyballscore" });
  });
  it("원본에만 있는 링크는 쓰지 않는다", () => {
    expect(parseTarget(body({ url: "(none)", original: "**Run URL:** https://github.com/a/b/actions/runs/1" }))).toBeNull();
    expect(parseTarget(null)).toBeNull();
  });
});

describe("judgeRecovery", () => {
  const NOW = Date.parse("2026-12-18T00:00:00Z");
  const CREATED = "2026-12-10T00:00:00Z";
  const run = (conclusion, day) => ({ conclusion, at: `2026-12-${day}T00:00:00Z` });
  const judge = (runs, created = CREATED) => judgeRecovery(runs, created, NOW, 3).recovered;

  it("이슈가 생긴 뒤 성공했고 3일간 실패가 없으면 닫는다", () => {
    expect(judge([run("failure", "10"), run("success", "12"), run("success", "17")])).toBe(true);
  });
  it("계속 실패 중이면 오래된 이슈도 닫지 않는다", () => {
    expect(judge([run("success", "09"), run("failure", "10"), run("failure", "17")])).toBe(false);
  });
  it("성공과 실패를 오가면 최신이 성공이어도 닫지 않는다", () => {
    expect(judge([run("failure", "16"), run("success", "17")])).toBe(false);
  });
  it("이슈 이전의 성공은 복구가 아니다", () => {
    expect(judge([run("success", "09")])).toBe(false);
  });
  it("건너뛰거나 취소된 실행은 성공으로 치지 않는다", () => {
    expect(judge([run("failure", "10"), run("skipped", "16"), run("cancelled", "17")])).toBe(false);
    expect(judge([])).toBe(false);
  });
  it("생긴 지 3일 안 된 이슈는 기다린다", () => {
    expect(judge([run("success", "17")], "2026-12-16T00:00:00Z")).toBe(false);
  });
});
