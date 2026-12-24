import { describe, it, expect, vi } from "vitest";
import { runGapPullRounds } from "../generate-lesson.mjs";
import { formatRejectedTopics } from "../lib/entry-dedup.mjs";

const t = (topic_text, category = "frontend-ai") => ({ topic_text, category, rationale: "r" });
const quiet = () => {};

describe("gap-pull 중복 skip 대체 주제 (cycle 1908)", () => {
  it("중복 skip 한 자리만 대체 주제로 다시 채운다", async () => {
    const generate = vi.fn(async (topic) =>
      topic.topic_text === "웹 워커 소형 LLM"
        ? { skipped: true, slug: "frontend-ai/web-worker-llm", duplicateOf: "frontend-ai/offline-first-pwa" }
        : { slug: `x/${topic.topic_text}` });
    const pickReplacements = vi.fn(async (rejected) => {
      expect(rejected).toEqual([{ skipped: true, slug: "frontend-ai/web-worker-llm", duplicateOf: "frontend-ai/offline-first-pwa", topicText: "웹 워커 소형 LLM" }]);
      return [t("접근성 검사 자동화")];
    });
    const out = await runGapPullRounds({ topics: [t("웹 워커 소형 LLM"), t("델타 레이크", "data-engineering")], generate, pickReplacements, log: quiet });
    expect(out.results.map((r) => r.slug)).toEqual(["x/델타 레이크", "x/접근성 검사 자동화"]);
    expect(out).toMatchObject({ attempted: 3, failed: 0 });
    expect(out.skipped).toHaveLength(1);
    expect(generate.mock.calls.map((c) => c[2])).toEqual([0, 0, 1]);
  });

  it("대체 주제도 중복이면 더 시도하지 않는다 (생성 호출 상한 2배)", async () => {
    const generate = vi.fn(async () => ({ skipped: true, slug: "a/b", duplicateOf: "a/c" }));
    const pickReplacements = vi.fn(async (rejected) => rejected.map((_, i) => t(`대체 ${i}`)));
    const out = await runGapPullRounds({ topics: [t("1"), t("2")], generate, pickReplacements, log: quiet });
    expect(pickReplacements).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(4);
    expect(out).toMatchObject({ attempted: 4, failed: 0 });
    expect(out.skipped).toHaveLength(4);
  });

  it("skip 이 없으면 대체 주제를 고르지 않는다", async () => {
    const pickReplacements = vi.fn();
    const out = await runGapPullRounds({ topics: [t("1"), t("2")], generate: async (x) => ({ slug: x.topic_text }), pickReplacements, log: quiet });
    expect(pickReplacements).not.toHaveBeenCalled();
    expect(out).toMatchObject({ attempted: 2, failed: 0 });
  });

  it("대체 주제 고르기가 실패해도 첫 라운드 결과로 끝내고 실패로 세지 않는다", async () => {
    const logs = [];
    const out = await runGapPullRounds({
      topics: [t("1")],
      generate: async () => ({ skipped: true, slug: "a/b", duplicateOf: "a/c" }),
      pickReplacements: async () => { throw new Error("503"); },
      log: (m) => logs.push(m),
    });
    expect(out).toMatchObject({ attempted: 1, failed: 0 });
    expect(logs.some((m) => m.includes("대체 주제 선정 실패 — 503"))).toBe(true);
  });

  it("생성 예외는 실패로 센다 (E6 이슈 유지)", async () => {
    const out = await runGapPullRounds({
      topics: [t("1"), t("2")],
      generate: async (x) => { if (x.topic_text === "2") throw new Error("잘림"); return { slug: "ok" }; },
      pickReplacements: vi.fn(),
      log: quiet,
    });
    expect(out).toMatchObject({ attempted: 2, failed: 1 });
  });

  it("버려진 주제와 겹친 기존 글 제목을 짝으로 보여준다", () => {
    const bySlug = new Map([["frontend-ai/offline-first-pwa", { frontmatter: { title: "오프라인 퍼스트 PWA 소형 LLM" } }]]);
    expect(formatRejectedTopics([{ topicText: "웹 워커 소형 LLM", duplicateOf: "frontend-ai/offline-first-pwa" }], bySlug))
      .toBe('- "웹 워커 소형 LLM" → 기존 "오프라인 퍼스트 PWA 소형 LLM" (frontend-ai/offline-first-pwa) 와 본문이 겹쳐 버려짐');
    expect(formatRejectedTopics([{ topicText: "x", duplicateOf: "gone/slug" }], new Map())).toContain('기존 "gone/slug"');
    expect(formatRejectedTopics([], bySlug)).toBe("");
  });
});
