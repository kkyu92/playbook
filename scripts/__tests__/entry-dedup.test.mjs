import { describe, it, expect } from "vitest";
import {
  slugTokens,
  slugSimilarity,
  findNearDuplicateSlug,
  findNearDuplicatePairs,
  excludeReviewedPairs,
  formatExistingTitlesForPrompt,
  NEAR_DUP_THRESHOLD,
} from "../lib/entry-dedup.mjs";

describe("entry-dedup", () => {
  it("충돌 접미사 -xxxx 와 범용어 제거", () => {
    expect([...slugTokens("agents/multi-agent-state-synchronization-conflict-resolution-6ofd")]).toEqual([
      "multi", "state", "synchronization", "conflict", "resolution",
    ]);
  });

  it("실측 중복: 정확 충돌 + 접미사 (6ofd) = 1.0", () => {
    expect(slugSimilarity(
      "agents/multi-agent-state-synchronization-conflict-resolution-6ofd",
      "agents/multi-agent-state-synchronization-conflict-resolution",
    )).toBe(1);
  });

  it("영문만 4글자 꼬리는 단어로 본다 — 꼬리를 뗀 slug 가 목록에 있을 때만 충돌 접미사 (cycle 1918)", () => {
    // 이전: -auth / -cron 을 접미사로 떼서 1.0 → 다른 주제 생성 후보가 근사 중복 skip
    expect(findNearDuplicateSlug("agents/webhook-retry-queue-auth", ["agents/webhook-retry-queue-cron"])).toBeNull();
    expect([...slugTokens("data-engineering/on-device-vector-db-jit-semantic-search-lsm-hnsw")]).toContain("hnsw");
    expect([...slugTokens("journal/playbook-journal-060-cycle-1550")]).toContain("1550");
    // 실측 충돌 fagy (영문만) — 원본이 목록에 있으면 뗀다
    const known = new Set(["agents/multi-agent-task-delegation-coordination-patterns"]);
    expect(slugSimilarity("agents/multi-agent-task-delegation-coordination-patterns-fagy",
      "agents/multi-agent-task-delegation-coordination-patterns", known)).toBe(1);
    expect(findNearDuplicatePairs([
      "agents/multi-agent-task-delegation-coordination-patterns-fagy",
      "agents/multi-agent-task-delegation-coordination-patterns",
    ])[0].score).toBe(1);
  });

  it("실측 중복: 꼬리 단어 1개 차이 (-pipeline) 는 임계값 이상", () => {
    expect(slugSimilarity(
      "data-engineering/llm-finetuning-high-quality-dataset-refinement-pipeline",
      "data-engineering/llm-finetuning-high-quality-dataset-refinement",
    )).toBeGreaterThanOrEqual(NEAR_DUP_THRESHOLD);
  });

  it("실측 중복: 어순만 다른 변주 = 1.0", () => {
    expect(slugSimilarity(
      "harness-engineering/multi-llm-external-api-harness-integration-patterns",
      "harness-engineering/multi-llm-external-api-integration-harness-patterns",
    )).toBe(1);
  });

  it("같은 테마 다른 하위 주제는 안 잡음", () => {
    expect(slugSimilarity(
      "agents/multi-agent-state-synchronization-conflict-resolution",
      "agents/multi-agent-communication-conflict-resolution-patterns",
    )).toBeLessThan(NEAR_DUP_THRESHOLD);
  });

  it("다른 카테고리는 비교하지 않음", () => {
    expect(findNearDuplicateSlug("agents/foo-bar-baz", ["evaluation/foo-bar-baz"])).toBeNull();
    expect(findNearDuplicateSlug("agents/foo-bar-baz", ["agents/baz-bar-foo-patterns"])).toEqual({ slug: "agents/baz-bar-foo-patterns", score: 1 });
  });

  it("정확히 같은 slug = 중복 (생성 후보는 아직 저장 전 — cycle 1657 회귀)", () => {
    // 이전엔 자기 자신으로 간주해 건너뜀 → 정확 충돌이 -xxxx 접미사로 저장 (h7hc / li7y / w9o7)
    expect(findNearDuplicateSlug("agents/foo-bar", ["agents/foo-bar"])).toEqual({ slug: "agents/foo-bar", score: 1 });
  });

  it("pair 탐지는 카테고리 안에서만, score 내림차순", () => {
    const pairs = findNearDuplicatePairs([
      "agents/p-q-r-s", "agents/p-q-r-s-t", "agents/x-y", "evaluation/p-q-r-s", "agents/s-r-q-p",
    ]);
    expect(pairs.map((p) => [p.a, p.b, p.score])).toEqual([
      ["agents/p-q-r-s", "agents/s-r-q-p", 1],
      ["agents/p-q-r-s", "agents/p-q-r-s-t", 0.8],
      ["agents/p-q-r-s-t", "agents/s-r-q-p", 0.8],
    ]);
  });

  it("프롬프트 목록: archived 제외 + 최신순 + 상한", () => {
    const entries = [
      { slug: "agents/old", frontmatter: { title: "옛 주제", date: "2026-01-01" } },
      { slug: "agents/new", frontmatter: { title: "새 주제", date: "2026-12-01" } },
      { slug: "agents/arch", frontmatter: { title: "통합됨", date: "2026-12-05", status: "archived" } },
      { slug: "evaluation/x", frontmatter: { title: "평가", date: "2026-06-01" } },
    ];
    expect(formatExistingTitlesForPrompt(entries, ["agents"], 1)).toBe("### agents\n- 새 주제");
    expect(formatExistingTitlesForPrompt(entries, ["nope"])).toBe("(없음)");
  });

  it("검토 완료 쌍은 순서 무관하게 제외", () => {
    const pairs = [
      { a: "x/a-b", b: "x/a-c", score: 0.8 },
      { a: "x/d-e", b: "x/d-f", score: 0.8 },
    ];
    const out = excludeReviewedPairs(pairs, [{ a: "x/a-c", b: "x/a-b", reason: "다른 주제" }]);
    expect(out).toEqual([{ a: "x/d-e", b: "x/d-f", score: 0.8 }]);
    expect(excludeReviewedPairs(pairs)).toHaveLength(2);
  });
});
