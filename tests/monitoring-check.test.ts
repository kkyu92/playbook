import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
// .mjs 단일 원천 — JS file
import {
  classifyMonitoringSignature,
  triageInbound,
  extractFingerprint,
  MONITORING_PATTERNS,
  FANOUT_FINGERPRINTS,
} from "../scripts/lib/monitoring-check.mjs";

describe("classifyMonitoringSignature — compiled-truth 분류표 정합", () => {
  it("402 DEPLOYMENT_DISABLED → track-open (닫으면 재생성 — cycle 1660 정책)", () => {
    const r = classifyMonitoringSignature(
      "status=402 body=Payment required\n\nDEPLOYMENT_DISABLED",
    );
    expect(r?.id).toBe("vercel-402-deployment-disabled");
    expect(r?.action).toBe("track-open");
  });

  it("TypeError: fetch failed → reference-comment (미해결 지속형)", () => {
    const r = classifyMonitoringSignature(
      'health.leagues select failed: TypeError: fetch failed',
    );
    expect(r?.id).toBe("health-query-fetch-failed");
    expect(r?.action).toBe("reference-comment");
  });

  it("게이트웨이 HTML blip → reference-close", () => {
    const r = classifyMonitoringSignature(
      "select failed: <!DOCTYPE html><html>502 Bad Gateway</html>",
    );
    expect(r?.id).toBe("gateway-html-blip");
  });

  it("402 가 fetch failed 와 동반 fan-out 시 플랫폼 패턴 우선", () => {
    const r = classifyMonitoringSignature(
      "DEPLOYMENT_DISABLED ... TypeError: fetch failed",
    );
    expect(r?.id).toBe("vercel-402-deployment-disabled");
  });

  it("미지 시그니처 / 빈 입력 → null (신규 조사)", () => {
    expect(classifyMonitoringSignature("totally new error")).toBeNull();
    expect(classifyMonitoringSignature("")).toBeNull();
  });

  it("각 패턴 solution 경로는 docs/solutions/monitoring/ 아래", () => {
    for (const p of MONITORING_PATTERNS) {
      expect(p.solution.startsWith("docs/solutions/monitoring/")).toBe(true);
    }
  });
});

describe("triageInbound — 일괄 분류", () => {
  it("classified / unknown 분리", () => {
    const { classified, unknown } = triageInbound([
      { number: 1, body: "DEPLOYMENT_DISABLED" },
      { number: 2, body: "something else" },
    ]);
    expect(classified.map((c) => c.number)).toEqual([1]);
    expect(unknown.map((u) => u.number)).toEqual([2]);
  });
});

describe("fingerprint fan-out 분류 (cycle 1611 — inbound body 에 에러 원문 부재)", () => {
  const fpBody = (fp: string) => `**Fingerprint:** \`${fp}\`\n**Environment:** \`production\``;

  it("extractFingerprint — inbound 메타에서 fingerprint 추출", () => {
    expect(extractFingerprint(fpBody("health-alert-failure"))).toBe(
      "health-alert-failure",
    );
    expect(extractFingerprint("no meta here")).toBeNull();
    expect(extractFingerprint("")).toBeNull();
  });

  it("3종+ fan-out fingerprint 동시 존재 → vercel-402 family 분류", () => {
    const { classified, unknown } = triageInbound([
      { number: 1, body: fpBody("health-alert-failure") },
      { number: 2, body: fpBody("runtime-error-alert-failure") },
      { number: 3, body: fpBody("deploy-drift-alert-failure") },
      { number: 4, body: "totally new error" },
    ]);
    expect(classified.map((c) => c.number)).toEqual([1, 2, 3]);
    expect(classified.every((c) => c.id === "vercel-402-deployment-disabled")).toBe(true);
    expect(classified.every((c) => c.basis === "fingerprint-fanout")).toBe(true);
    expect(unknown.map((u) => u.number)).toEqual([4]);
  });

  it("fan-out 2종 이하 + live402 미확인 → unknown 유지 (개별 버그 가능성)", () => {
    const { classified, unknown } = triageInbound([
      { number: 1, body: fpBody("health-alert-failure") },
      { number: 2, body: fpBody("runtime-error-alert-failure") },
    ]);
    expect(classified).toEqual([]);
    expect(unknown.map((u) => u.number)).toEqual([1, 2]);
  });

  it("live402 확인 시 fan-out 1종이어도 분류", () => {
    const { classified } = triageInbound(
      [{ number: 1, body: fpBody("mlb-schedule-status-backfill-failure") }],
      { live402: true },
    );
    expect(classified.map((c) => c.number)).toEqual([1]);
    expect(classified[0].basis).toBe("fingerprint-fanout");
  });

  it("body 시그니처 매칭은 basis=signature 로 fan-out 경로보다 우선", () => {
    const { classified } = triageInbound([
      { number: 1, body: "DEPLOYMENT_DISABLED " + fpBody("health-alert-failure") },
      { number: 2, body: fpBody("runtime-error-alert-failure") },
      { number: 3, body: fpBody("deploy-drift-alert-failure") },
      { number: 4, body: fpBody("heartbeat-stale-failure") },
    ]);
    expect(classified.find((c) => c.number === 1)?.basis).toBe("signature");
  });

  it("FANOUT_FINGERPRINTS — moneyball 4 alert + backfill 5종", () => {
    expect(FANOUT_FINGERPRINTS.size).toBe(5);
  });
});

describe("stale-prod family (cycle 1625 — 402 해소 후 배포 즉시 실패 phase)", () => {
  const fpBody = (fp: string) => `**Fingerprint:** \`${fp}\`\n**Environment:** \`Production\``;

  it("vercel-deploy-<sha> fingerprint → stale-prod 패턴 (signature)", () => {
    const r = classifyMonitoringSignature(fpBody("vercel-deploy-d98b53a"));
    expect(r?.id).toBe("vercel-deploy-instant-fail-stale-prod");
    expect(r?.action).toBe("reference-close");
  });

  it("vercel-deploy 실패가 섞인 batch 의 fan-out 4종 → 402 아닌 stale-prod 귀속", () => {
    const { classified, unknown } = triageInbound([
      { number: 1, body: fpBody("vercel-deploy-d98b53a") },
      { number: 2, body: fpBody("health-alert-failure") },
      { number: 3, body: fpBody("deploy-drift-alert-failure") },
    ]);
    expect(unknown).toEqual([]);
    expect(classified.every((c) => c.id === "vercel-deploy-instant-fail-stale-prod")).toBe(true);
    expect(classified.find((c) => c.number === 2)?.basis).toBe("fingerprint-fanout");
  });

  it("live402:false (curl 200 확인) + fan-out 3종+ → stale-prod 귀속", () => {
    const { classified } = triageInbound(
      [
        { number: 1, body: fpBody("health-alert-failure") },
        { number: 2, body: fpBody("runtime-error-alert-failure") },
        { number: 3, body: fpBody("heartbeat-stale-failure") },
      ],
      { live402: false },
    );
    expect(classified.every((c) => c.id === "vercel-deploy-instant-fail-stale-prod")).toBe(true);
  });

  it("live402:true 면 vercel-deploy 동반이어도 fan-out 은 402 귀속 유지", () => {
    const { classified } = triageInbound(
      [
        { number: 1, body: fpBody("vercel-deploy-abc1234") },
        { number: 2, body: fpBody("health-alert-failure") },
      ],
      { live402: true },
    );
    expect(classified.find((c) => c.number === 2)?.id).toBe("vercel-402-deployment-disabled");
  });

  it("fan-out 반복 cron fingerprint 는 family 무관 track-open, sha fingerprint 는 reference-close (cycle 1683)", () => {
    const { classified } = triageInbound([
      { number: 1, body: fpBody("vercel-deploy-d98b53a") },
      { number: 2, body: fpBody("health-alert-failure") },
    ]);
    expect(classified.find((c) => c.number === 1)?.action).toBe("reference-close");
    expect(classified.find((c) => c.number === 2)?.action).toBe("track-open");
    const live = triageInbound([{ number: 3, body: fpBody("heartbeat-stale-failure") }], { live402: true });
    expect(live.classified[0].action).toBe("track-open");
  });

  it("sha 아닌 vercel-deploy 접두어는 매칭 X", () => {
    expect(classifyMonitoringSignature(fpBody("vercel-deploy-failure"))).toBeNull();
  });
});

describe("Claude CLI 사용량 한도 (cycle 1786 — 인증 만료로 오분류된 #6220)", () => {
  // #6220 원문 그대로: 워커 token-monitor 가 "weekly limit|usage limit" 만 보고 한도로 판정해
  // 모델 이름이 들어간 새 문구를 놓치고 critical "재로그인 하라" 로 보냄
  const issue6220 = [
    "**Source:** `kkyu92/blog-autopilot`",
    "**Fingerprint:** `claude-cli-token-dead-2026-12-16`",
    "claude --print 'ok' 실패. 다음 KST 01:17 cron 에서 healthcheck fail → 전체 publish skip 위험.",
    "stderr: ",
    "stdout: You've hit your Fable limit · resets Dec 20 at 7pm (Asia/Seoul). Switch to another model to continue.",
    "1. home-mbp 터미널에서: claude logout && claude login (브라우저 재인증)",
  ].join("\n");

  it("모델 이름이 든 한도 문구 → claude-cli-usage-limit (재로그인 권고 무시)", () => {
    const r = classifyMonitoringSignature(issue6220);
    expect(r?.id).toBe("claude-cli-usage-limit");
    expect(r?.action).toBe("reference-close");
  });

  it("이전 문구 (weekly limit / usage limit / You've hit your limit) 도 같은 분류", () => {
    for (const s of [
      "stdout: You've hit your limit · resets 3am",
      "Claude AI weekly limit reached",
      "Claude usage limit reached",
    ]) {
      expect(classifyMonitoringSignature(s)?.id).toBe("claude-cli-usage-limit");
    }
  });

  it("진짜 인증 실패 문구는 한도로 분류하지 않음", () => {
    expect(
      classifyMonitoringSignature(
        "stdout: Invalid API key · Please run /login\nclaude logout && claude login",
      ),
    ).toBeNull();
  });

  // cycle 1790: 11/19~21 의 3건은 "reached your" 문구라 hit 만 보던 패턴이 놓쳤다
  it("'reached your <모델> limit' 문구도 한도", () => {
    expect(
      classifyMonitoringSignature(
        "stdout: You've reached your Fable 5 limit. /model to switch models.",
      )?.id,
    ).toBe("claude-cli-usage-limit");
  });

  // 지어낸 문구가 아니라 워커가 실제로 보낸 원본 전부로 검사한다 (raw-sources 는 불변)
  it("보관된 claude-cli-token-dead 원본: 한도 문구는 전부 한도, 인증 실패는 전부 미분류", () => {
    const dir = join(process.cwd(), "raw-sources/_archive");
    const files = readdirSync(dir).filter((f) => f.includes("claude-cli-token-dead"));
    expect(files.length).toBeGreaterThanOrEqual(30);
    const wrong: string[] = [];
    let limits = 0;
    let auths = 0;
    for (const f of files) {
      const text = readFileSync(join(dir, f), "utf8");
      const stdout = text.match(/^stdout:.*$/m)?.[0] ?? "";
      const id = classifyMonitoringSignature(text)?.id ?? null;
      if (/limit/i.test(stdout)) {
        limits++;
        if (id !== "claude-cli-usage-limit") wrong.push(`${f}: 한도인데 ${id}`);
      } else if (/Failed to authenticate|Invalid API key/i.test(stdout)) {
        auths++;
        if (id !== null) wrong.push(`${f}: 인증 실패인데 ${id}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(limits).toBeGreaterThanOrEqual(17);
    expect(auths).toBeGreaterThanOrEqual(10);
  });
});
