import { describe, it, expect } from "vitest";
import {
  REASON_MAX_CHARS,
  extractRejectionReason,
  normalizeRejectedIssues,
  formatRejectionsForPrompt,
} from "../lib/scout-rejections.mjs";

const issue = (over = {}) => ({
  number: 6193,
  title: "🔭 [Scout/moneyballscore] Linux 서버 메모리 압축(zswap/zram) 적용",
  labels: [{ name: "scout-idea" }, { name: "worker/moneyballscore" }],
  stateReason: "NOT_PLANNED",
  closedAt: "2026-12-14T03:00:00Z",
  comments: [{ body: "cycle 1659 worker-incident-triage — 적용 대상 없음. 직접 운영하는 Linux 서버가 없음." }],
  ...over,
});

describe("scout-rejections", () => {
  it("triage 머리말을 떼고 사유만 남김", () => {
    expect(extractRejectionReason(issue().comments)).toBe("적용 대상 없음. 직접 운영하는 Linux 서버가 없음.");
  });

  it("마지막 코멘트가 Duplicate of 면 기각 사유 아님 (테마 통합)", () => {
    expect(extractRejectionReason([{ body: "뭔가" }, { body: "Duplicate of #6014 — 테마 통합" }])).toBeNull();
  });

  it("코멘트 없으면 null, 긴 사유는 상한에서 자름", () => {
    expect(extractRejectionReason([])).toBeNull();
    const long = extractRejectionReason([{ body: "가".repeat(500) }]);
    expect(long.length).toBe(REASON_MAX_CHARS);
    expect(long.endsWith("…")).toBe(true);
  });

  it("not planned + 사유 있는 워커 이슈만, 최근 종결 순", () => {
    const out = normalizeRejectedIssues([
      issue({ number: 1, closedAt: "2026-12-01T00:00:00Z", comments: [{ body: "적용 대상 없음. 사유 1" }] }),
      issue({ number: 2, closedAt: "2026-12-10T00:00:00Z", comments: [{ body: "적용 대상 없음. 사유 2" }] }),
      issue({ number: 3, stateReason: "COMPLETED", comments: [{ body: "적용 대상 없음. 사유 3" }] }),
      issue({ number: 4, comments: [{ body: "Duplicate of #1" }] }),
      issue({ number: 5, comments: [] }),
      issue({ number: 6, labels: [{ name: "scout-idea" }] }),
    ]);
    expect(out.map((r) => r.number)).toEqual([2, 1]);
    expect(out[0]).toMatchObject({ worker: "moneyballscore", title: "Linux 서버 메모리 압축(zswap/zram) 적용" });
  });

  it("보류 코멘트 (재검토 / carry-over) 는 기각 사유 아님", () => {
    expect(extractRejectionReason([{ body: "보관 종료 (사용자 선별): 같은 주제가 다시 생성되면 재검토." }])).toBeNull();
    expect(extractRejectionReason([{ body: "신규 영역. carry-over → TODOS.md" }])).toBeNull();
  });

  it("여러 이슈에 똑같은 사유 = 일괄 종료 문구라 제외", () => {
    const bulk = [{ body: "일괄 정리로 닫음." }];
    const out = normalizeRejectedIssues([
      issue({ number: 1, comments: bulk }),
      issue({ number: 2, comments: bulk }),
      issue({ number: 3 }),
    ]);
    expect(out.map((r) => r.number)).toEqual([3]);
  });

  it("배열 아닌 입력은 빈 배열", () => {
    expect(normalizeRejectedIssues(null)).toEqual([]);
  });

  it("프롬프트 포맷 — 워커별 그룹, 워커당 상한, 비면 (없음)", () => {
    expect(formatRejectionsForPrompt([])).toBe("(없음)");
    const rejected = normalizeRejectedIssues([
      issue({ number: 1, closedAt: "2026-12-01T00:00:00Z", comments: [{ body: "적용 대상 없음. 사유 1" }] }),
      issue({ number: 2, closedAt: "2026-12-10T00:00:00Z", title: "🔭 [Scout/moneyballscore] 최신 건", comments: [{ body: "적용 대상 없음. 사유 2" }] }),
      issue({ number: 3, labels: [{ name: "worker/blog-autopilot" }], comments: [{ body: "적용 대상 없음. 사유 3" }] }),
    ]);
    const text = formatRejectionsForPrompt(rejected, 1);
    expect(text).toContain("### moneyballscore\n- \"최신 건\" → 기각: 적용 대상 없음. 사유 2");
    expect(text).toContain("### blog-autopilot");
    expect(text).not.toContain("사유 1");
    expect(text.match(/^- /gm).length).toBe(2);
  });
});
