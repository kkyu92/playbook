import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { normalizeFingerprint, findOpenIssue } from "../lib/inbound-fingerprint.mjs";

// cycle 1806: 30자 절단 태그로 dedup 하던 시절 서로 다른 오류가 한 이슈에 흡수된 실제 사례들
const issue = (number, fp, createdAt = "2026-12-14T00:00:00Z", title = "") => ({
  number,
  title: title || `🟠 Inbound incident: x (from moneyball) [fp:${normalizeFingerprint(fp)}]`,
  body: `**Source:** \`kkyu92/moneyballscore\`\n**Fingerprint:** \`${fp}\`\n`,
  createdAt,
});

describe("normalizeFingerprint", () => {
  it("짧은 fingerprint 는 이전 태그와 같다 (열린 이슈 제목 유지)", () => {
    expect(normalizeFingerprint("health-alert-failure")).toBe("health-alert-failure");
  });

  it("30자에서 자르지 않는다", () => {
    expect(normalizeFingerprint("mlb-schedule-status-backfill-failure")).toBe("mlb-schedule-status-backfill-failure");
  });

  it("끝의 날짜는 뺀다", () => {
    expect(normalizeFingerprint("claude-cli-token-dead-2026-12-19")).toBe("claude-cli-token-dead");
  });

  it("허용 외 문자는 - 로, 연속 - 는 하나로, 80자 제한", () => {
    expect(normalizeFingerprint("Foo bar__baz")).toBe("foo-bar-baz");
    expect(normalizeFingerprint("a".repeat(100))).toHaveLength(80);
    expect(normalizeFingerprint("")).toBe("");
  });
});

describe("대문자 fingerprint (cycle 1896)", () => {
  it("대문자를 지우지 않고 소문자로 바꾼다", () => {
    expect(normalizeFingerprint("Health-Alert-Failure")).toBe("health-alert-failure");
    expect(normalizeFingerprint("Sentry: TypeError")).toBe("sentry-typeerror");
  });

  it("접두사만 대문자로 다른 두 오류를 한 이슈로 합치지 않는다", () => {
    expect(findOpenIssue([issue(1, "ABC-timeout")], { fingerprint: "XYZ-timeout" })).toBeNull();
    expect(findOpenIssue([issue(1, "health-alert-failure")], { fingerprint: "Health-Alert-Failure" })).toBe(1);
  });
});

describe("findOpenIssue", () => {
  it("앞 30자가 같은 다른 Sentry 오류를 재발로 흡수하지 않는다 (#4192 사례)", () => {
    const open = [issue(4192, "sentry-error-app-next-server-chunks-ssr-root-of-the-server-0")];
    expect(findOpenIssue(open, { fingerprint: "sentry-error-app-next-server-chunks-root-of-the-server-16o01" })).toBeNull();
    expect(findOpenIssue(open, { fingerprint: "sentry-error-app-next-server-chunks-ssr-root-of-the-server-0" })).toBe(4192);
  });

  it("서로 다른 브랜치 CI 실패를 묶지 않는다 (#2275 사례)", () => {
    const open = [issue(2275, "ci-develop-cycle-silent-drift-wave-209-fa533b986ea1aec528905")];
    expect(findOpenIssue(open, { fingerprint: "ci-develop-cycle-silent-drift-wave-213-b94353533cbfe8b7d6292" })).toBeNull();
  });

  it("옛 30자 태그 제목으로 열린 이슈도 본문으로 매칭 (#6212·#6220 전환)", () => {
    const open = [
      issue(6212, "mlb-schedule-status-backfill-failure", "2026-12-14T02:39:38Z", "🟡 Inbound raw: x (from moneyball) [fp:mlb-schedule-status-backfill-f]"),
      issue(6220, "claude-cli-token-dead-2026-12-16", "2026-12-16T04:22:17Z", "🟠 Inbound incident: x (from blog-autopilot) [fp:claude-cli-token-dead-2026-12-]"),
    ];
    expect(findOpenIssue(open, { fingerprint: "mlb-schedule-status-backfill-failure" })).toBe(6212);
    expect(findOpenIssue(open, { fingerprint: "claude-cli-token-dead-2026-12-20" })).toBe(6220);
  });

  it("같은 fingerprint 가 여럿이면 가장 최근", () => {
    const open = [issue(1, "health-alert-failure", "2026-12-01T00:00:00Z"), issue(2, "health-alert-failure", "2026-12-02T00:00:00Z")];
    expect(findOpenIssue(open, { fingerprint: "health-alert-failure" })).toBe(2);
  });

  it("fingerprint 없으면 제목의 해시 태그 정확 일치", () => {
    const open = [{ number: 7, title: "x [fp:abcd1234]", body: "**Fingerprint:** `(auto: abcd1234)`", createdAt: "" }];
    expect(findOpenIssue(open, { fingerprint: "", tag: "abcd1234" })).toBe(7);
    expect(findOpenIssue(open, { fingerprint: "", tag: "abcd" })).toBeNull();
  });
});

describe("auto-ingest.yml 연결", () => {
  const wf = fs.readFileSync(path.join(process.cwd(), ".github", "workflows", "auto-ingest.yml"), "utf-8");

  it("태그 생성과 dedup 이 CLI 를 쓰고 30자 절단이 남아 있지 않다", () => {
    expect(wf).toContain('node scripts/inbound-fingerprint.mjs norm "$FINGERPRINT"');
    expect(wf).toContain('node scripts/inbound-fingerprint.mjs match "$FINGERPRINT" "$FP_SHORT"');
    expect(wf).not.toMatch(/cut -c1-30/);
    expect(wf).toMatch(/--json number,title,body,createdAt \\\s*\n\s*\| node scripts\/inbound-fingerprint\.mjs match/);
  });

  it("CLI 가 gh issue list JSON 을 stdin 으로 받아 번호를 출력", () => {
    const cli = path.join(process.cwd(), "scripts", "inbound-fingerprint.mjs");
    const input = JSON.stringify([issue(6208, "health-alert-failure")]);
    const hit = spawnSync("node", [cli, "match", "health-alert-failure", "health-alert-failure"], { input, encoding: "utf-8" });
    expect(hit.status).toBe(0);
    expect(hit.stdout).toBe("6208");
    const miss = spawnSync("node", [cli, "match", "heartbeat-stale-failure", "heartbeat-stale-failure"], { input, encoding: "utf-8" });
    expect(miss.stdout).toBe("");
    const norm = spawnSync("node", [cli, "norm", "claude-cli-token-dead-2026-12-19"], { encoding: "utf-8" });
    expect(norm.stdout).toBe("claude-cli-token-dead");
  });
});
