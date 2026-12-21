import { describe, it, expect } from "vitest";
import {
  extractFingerprint,
  findStaleReminders,
  findUnacknowledgedIncidents,
  isBlockedExternal,
  lessonCovers,
} from "../lib/incident-correlation.mjs";

describe("extractFingerprint — Issue title 파싱 (Phase 4a D5)", () => {
  it("표준 [fp:xxxx] 패턴 추출", () => {
    expect(
      extractFingerprint("🟠 Inbound incident: Foo (from bar) [fp:abc12345]"),
    ).toBe("abc12345");
  });

  it("fingerprint 없는 title → null", () => {
    expect(extractFingerprint("🟡 Inbound raw: Foo (from bar)")).toBe(null);
  });

  it("hyphen 포함 fingerprint", () => {
    expect(extractFingerprint("title [fp:user-defined-key-123]")).toBe(
      "user-defined-key-123",
    );
  });

  it("null/undefined 안전 — null", () => {
    expect(extractFingerprint(null)).toBe(null);
    expect(extractFingerprint(undefined)).toBe(null);
  });
});

describe("findUnacknowledgedIncidents — D5 reminder 트리거 (Phase 4a)", () => {
  const NOW = new Date("2026-04-29T00:00:00Z");

  function mkIssue(num, title, daysAgo) {
    const created = new Date(NOW.getTime() - daysAgo * 24 * 3600 * 1000);
    return { number: num, title, createdAt: created.toISOString() };
  }

  function mkLesson(body, daysAgo) {
    const created = new Date(NOW.getTime() - daysAgo * 24 * 3600 * 1000);
    return { title: body.split("\n")[0], body, createdAt: created.toISOString() };
  }

  it("incident 만 있고 lesson 없음 + 3일 이상 지남 → reminder 대상", () => {
    const incidents = [mkIssue(1, "incident: foo [fp:aaa1]", 5)];
    const lessons = [];
    const r = findUnacknowledgedIncidents(incidents, lessons, NOW);
    expect(r).toHaveLength(1);
    expect(r[0].number).toBe(1);
  });

  it("incident + 본문에 같은 fingerprint 를 적은 lesson 커밋 → 제외", () => {
    const incidents = [mkIssue(1, "incident: foo [fp:aaa1]", 5)];
    const lessons = [mkLesson("lesson: foo\n\nfingerprint: aaa1", 2)];
    const r = findUnacknowledgedIncidents(incidents, lessons, NOW);
    expect(r).toHaveLength(0);
  });

  it("incident 가 3일 안 지남 → 제외 (cutoff 미달)", () => {
    const incidents = [mkIssue(1, "incident: foo [fp:aaa1]", 1)];
    const r = findUnacknowledgedIncidents(incidents, [], NOW);
    expect(r).toHaveLength(0);
  });

  it("fingerprint 추출 불가 incident → 제외 (추적 불가)", () => {
    const incidents = [mkIssue(1, "incident: foo (no fingerprint)", 5)];
    const r = findUnacknowledgedIncidents(incidents, [], NOW);
    expect(r).toHaveLength(0);
  });

  it("reminderDays=7 커스텀 → 5일 incident 도 cutoff 미달", () => {
    const incidents = [mkIssue(1, "incident: foo [fp:aaa1]", 5)];
    const r = findUnacknowledgedIncidents(incidents, [], NOW, 7);
    expect(r).toHaveLength(0);
  });

  it("여러 incident 중 일부만 매칭 lesson → 미해결만 반환", () => {
    const incidents = [
      mkIssue(1, "i1 [fp:aaa1]", 5),
      mkIssue(2, "i2 [fp:bbb2]", 5),
      mkIssue(3, "i3 [fp:ccc3]", 5),
    ];
    const lessons = [mkLesson("lesson: b\n\nfingerprint: bbb2", 1)];
    const r = findUnacknowledgedIncidents(incidents, lessons, NOW);
    expect(r.map((x) => x.number).sort()).toEqual([1, 3]);
  });

  it("같은 fp 의 incident 여러 건 → 가장 오래된 1건만 반환 (reminder 중복 차단)", () => {
    const incidents = [
      mkIssue(1, "i1 [fp:dup1]", 5),
      mkIssue(2, "i2 [fp:dup1]", 4),
      mkIssue(3, "i3 [fp:bbb2]", 5),
    ];
    const r = findUnacknowledgedIncidents(incidents, [], NOW);
    expect(r.map((x) => x.number).sort((a, b) => a - b)).toEqual([1, 3]);
  });

  it("blocked-external 라벨 incident → reminder 제외 (gh --json labels 형식)", () => {
    const incidents = [
      { ...mkIssue(1, "i1 [fp:health-alert-failure]", 5), labels: [{ name: "inbound" }, { name: "blocked-external" }] },
      { ...mkIssue(2, "i2 [fp:ci-main-abc]", 5), labels: [{ name: "inbound" }, { name: "incident" }] },
    ];
    const r = findUnacknowledgedIncidents(incidents, [], NOW);
    expect(r.map((x) => x.number)).toEqual([2]);
  });
});

describe("isBlockedExternal", () => {
  it("문자열/객체 라벨 모두 인식, labels 없으면 false", () => {
    expect(isBlockedExternal({ labels: ["blocked-external"] })).toBe(true);
    expect(isBlockedExternal({ labels: [{ name: "blocked-external" }] })).toBe(true);
    expect(isBlockedExternal({ labels: [{ name: "incident" }] })).toBe(false);
    expect(isBlockedExternal({})).toBe(false);
  });
});

describe("lessonCovers — lesson 커밋 본문 매칭 (cycle 1771)", () => {
  const INC = "2026-10-28T08:00:00Z";
  const after = (body) => ({ body, createdAt: "2026-11-02T09:02:36Z" });

  it("한 lesson 이 여러 fingerprint 를 적으면 각각 매칭 (Journal 093 실제 형식)", () => {
    const l = after(
      "lesson: ci-main 3 incident\n\nfingerprint: ci-main-5b865b4ea63ce55bd2da41\nfingerprint: ci-main-6c37991cdef87bfb156824",
    );
    expect(lessonCovers(l, "ci-main-5b865b4ea63ce55bd2da41", INC)).toBe(true);
    expect(lessonCovers(l, "ci-main-6c37991cdef87bfb156824", INC)).toBe(true);
    expect(lessonCovers(l, "ci-main-3a0110cc324c7dbb70e3f1", INC)).toBe(false);
  });

  it("30자에서 잘린 fp 는 잘린 값과 원래 값 모두 매칭", () => {
    const fp = "claude-cli-token-dead-2026-12-";
    expect(lessonCovers(after("fingerprint claude-cli-token-dead-2026-12-02 (hub#6027)"), fp, INC)).toBe(true);
    expect(lessonCovers(after("lesson: claude-cli-token-dead-2026-12- 5번째"), fp, INC)).toBe(true);
  });

  it("짧은 fp 가 다른 fp 의 일부면 매칭하지 않음", () => {
    expect(lessonCovers(after("fingerprint: health-alert-failure-v2"), "health-alert-failure", INC)).toBe(false);
    expect(lessonCovers(after("fingerprint: mlb-health-alert-failure"), "health-alert-failure", INC)).toBe(false);
    expect(lessonCovers(after("(health-alert-failure/heartbeat)"), "health-alert-failure", INC)).toBe(true);
  });

  it("incident 보다 먼저 쓴 lesson 은 재발을 가리지 않음", () => {
    const old = { body: "fingerprint: health-alert-failure", createdAt: "2026-10-16T00:00:00Z" };
    expect(lessonCovers(old, "health-alert-failure", INC)).toBe(false);
  });

  it("본문 없음 → false", () => {
    expect(lessonCovers({ createdAt: "2026-11-02T00:00:00Z" }, "aaa1", INC)).toBe(false);
  });
});

describe("findStaleReminders — 허브 incident 가 닫힌 reminder (cycle 1849)", () => {
  // 실제 reminder 본문 형식 (incident-followup.yml heredoc)
  const body = (n) =>
    `## 미해결 incident → lesson 변환 reminder\n\n**Hub incident:** https://github.com/kkyu92/playbook/issues/${n} (#${n})\n**Fingerprint:** \`x\``;
  const states = { 6067: "CLOSED", 6211: "OPEN" };
  const hubState = (n) => states[n] ?? null;

  it("허브 incident 가 닫혔으면 대상", () => {
    expect(findStaleReminders([{ number: 3264, body: body(6067) }], hubState)).toEqual([
      { number: 3264, hubIssue: 6067 },
    ]);
  });

  it("허브 incident 가 열려 있으면 유지", () => {
    expect(findStaleReminders([{ number: 1, body: body(6211) }], hubState)).toEqual([]);
  });

  it("조회 실패(null) 는 닫지 않음", () => {
    expect(findStaleReminders([{ number: 1, body: body(9999) }], hubState)).toEqual([]);
  });

  it("본문에 허브 링크가 없으면 건너뜀 — 사람이 만든 같은 라벨 이슈", () => {
    expect(findStaleReminders([{ number: 1, body: "수동 메모 #6067" }, { number: 2 }], hubState)).toEqual([]);
  });
});
