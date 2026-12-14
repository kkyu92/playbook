import { describe, it, expect } from "vitest";
import { resolveArticle, planScoutActions, generateSummary } from "../lib/scout-plan.mjs";
import { normalizeOpenIssues } from "../lib/scout-dedup.mjs";

const articles = [1, 2, 3, 4].map((n) => ({ title: `기사 ${n}`, link: `https://x/${n}`, description: "" }));

const m = (over) => ({ relevance: "high", action_plan: "계획", reason: "이유", ...over });

describe("resolveArticle", () => {
  it("1-based 정상 조회", () => {
    expect(resolveArticle(articles, 1).title).toBe("기사 1");
    expect(resolveArticle(articles, 4).title).toBe("기사 4");
  });
  it("범위 밖 / 0 / 음수 / 비정수 → undefined", () => {
    expect(resolveArticle(articles, 5)).toBeUndefined();
    expect(resolveArticle(articles, 0)).toBeUndefined();
    expect(resolveArticle(articles, -1)).toBeUndefined();
    expect(resolveArticle(articles, 1.5)).toBeUndefined();
    expect(resolveArticle(articles, "1")).toBeUndefined();
  });
});

describe("planScoutActions — playbook", () => {
  it("환각 index 는 cap 자리를 차지하지 않음 → 유효한 3번째 high 채택 (결함 1)", () => {
    const plan = planScoutActions(
      [
        m({ project_id: "playbook", article_index: 1, action_title: "A" }),
        m({ project_id: "playbook", article_index: 99, action_title: "환각" }),
        m({ project_id: "playbook", article_index: 3, action_title: "C" }),
      ],
      articles,
    );
    expect(plan.playbook.map((p) => p.match.action_title)).toEqual(["A", "C"]);
    expect(plan.skipped.map((s) => s.match.action_title)).toEqual(["환각"]);
  });
  it("high 는 최대 2개, medium 은 drop", () => {
    const plan = planScoutActions(
      [
        m({ project_id: "playbook", article_index: 1, action_title: "A", relevance: "medium" }),
        m({ project_id: "playbook", article_index: 2, action_title: "B" }),
        m({ project_id: "playbook", article_index: 3, action_title: "C" }),
        m({ project_id: "playbook", article_index: 4, action_title: "D" }),
      ],
      articles,
    );
    expect(plan.playbook.map((p) => p.match.action_title)).toEqual(["B", "C"]);
    expect(plan.skipped).toEqual([]);
  });
});

describe("planScoutActions — 워커", () => {
  const open = normalizeOpenIssues([
    { number: 5992, title: "🔭 [Scout/blog-autopilot] Self-hosted runner 및 OAuth 토큰 노출 여부 점검", labels: [{ name: "scout-idea" }, { name: "worker/blog-autopilot" }] },
  ]);

  it("open 백로그 중복 → reappear", () => {
    const plan = planScoutActions(
      [m({ project_id: "blog-autopilot", article_index: 1, action_title: "무관한 제목", duplicate_of: 5992 })],
      articles,
      open,
    );
    expect(plan.workers[0].action).toBe("reappear");
    expect(plan.workers[0].dup.number).toBe(5992);
  });

  it("같은 실행 안 같은 기사·같은 워커 2건 → 두 번째는 in-run-dup (결함 2)", () => {
    const plan = planScoutActions(
      [
        m({ project_id: "moneyballscore", article_index: 2, action_title: "Sentry 샘플링 조정" }),
        m({ project_id: "moneyballscore", article_index: 2, action_title: "PII 스크러빙 강화" }),
      ],
      articles,
    );
    expect(plan.workers.map((w) => w.action)).toEqual(["new", "in-run-dup"]);
  });

  it("같은 실행 안 제목 거의 동일 (다른 기사) → in-run-dup", () => {
    const plan = planScoutActions(
      [
        m({ project_id: "moneyballscore", article_index: 1, action_title: "Sentry beforeSend PII 스크러빙 강화" }),
        m({ project_id: "moneyballscore", article_index: 3, action_title: "Sentry beforeSend PII 스크러빙 강화 적용" }),
      ],
      articles,
    );
    expect(plan.workers.map((w) => w.action)).toEqual(["new", "in-run-dup"]);
  });

  it("같은 기사라도 워커가 다르면 각각 new", () => {
    const plan = planScoutActions(
      [
        m({ project_id: "moneyballscore", article_index: 2, action_title: "X 적용" }),
        m({ project_id: "blog-autopilot", article_index: 2, action_title: "X 적용" }),
      ],
      articles,
    );
    expect(plan.workers.map((w) => w.action)).toEqual(["new", "new"]);
  });

  it("범위 밖 index → skipped, workers 에 없음", () => {
    const plan = planScoutActions([m({ project_id: "moneyballscore", article_index: 31, action_title: "환각" })], articles);
    expect(plan.workers).toEqual([]);
    expect(plan.skipped).toHaveLength(1);
  });

  it("matches null/undefined 안전", () => {
    expect(planScoutActions(undefined, articles)).toEqual({ playbook: [], workers: [], skipped: [] });
  });
});

describe("generateSummary (결함 3)", () => {
  it("빈 결과", () => {
    expect(generateSummary([], planScoutActions([], articles))).toContain("반영할 만한 기사가 없습니다");
  });

  it("신규 / 재등장 / skip 을 구분해 표시", () => {
    const open = normalizeOpenIssues([
      { number: 7, title: "기존 이슈", labels: [{ name: "worker/moneyballscore" }] },
    ]);
    const plan = planScoutActions(
      [
        m({ project_id: "moneyballscore", article_index: 1, action_title: "재등장건", duplicate_of: 7 }),
        m({ project_id: "moneyballscore", article_index: 2, action_title: "신규건" }),
        m({ project_id: "moneyballscore", article_index: 2, action_title: "같은기사건" }),
        m({ project_id: "blog-autopilot", article_index: 50, action_title: "환각건" }),
      ],
      articles,
      open,
    );
    const out = generateSummary([{ slug: "s1", topic: "T" }], plan);
    expect(out).toContain("### playbook entries 생성 (1)");
    expect(out).toContain("### 워커 신규 이슈 (1)");
    expect(out).toMatch(/### 워커 신규 이슈 \(1\)\n\n- moneyballscore: 신규건/);
    expect(out).toContain("### 재등장 코멘트 (1)");
    expect(out).toContain("#7 ← moneyballscore: 재등장건 (llm)");
    expect(out).toContain("### skip (2)");
    expect(out).toContain('같은기사건 — 같은 실행의 "신규건" 와 중복');
    expect(out).toContain("환각건 — article_index 50 범위 밖");
    expect(out).not.toContain("워커 dispatch");
  });
});
