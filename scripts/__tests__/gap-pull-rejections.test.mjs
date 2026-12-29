import { describe, it, expect, onTestFinished } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadRejections, pruneRejections, mergeRejections, saveRejections } from "../lib/gap-pull-rejections.mjs";
import { formatRejectedTopics } from "../lib/entry-dedup.mjs";

/** 테스트가 끝나면 지워지는 임시 폴더 (cycle 2006 — 안 지워 vitest 실행마다 쌓였다) */
const tmpDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpr-"));
  onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const r = (topicText, duplicateOf = "frontend-ai/offline-first-pwa", date = "2026-12-20") => ({ date, topicText, duplicateOf });

describe("gap-pull 버려진 주제 실행 간 기억 (cycle 1919)", () => {
  it("파일이 없거나 깨졌으면 빈 목록", () => {
    const dir = tmpDir();
    expect(loadRejections(path.join(dir, "none.json"))).toEqual([]);
    fs.writeFileSync(path.join(dir, "bad.json"), "{not json");
    expect(loadRejections(path.join(dir, "bad.json"))).toEqual([]);
    fs.writeFileSync(path.join(dir, "shape.json"), JSON.stringify({ rejected: [{ topicText: 1 }, r("ok")] }));
    expect(loadRejections(path.join(dir, "shape.json"))).toEqual([r("ok")]);
  });

  it("저장 후 다시 읽으면 같은 목록", () => {
    const file = path.join(tmpDir(), "x.json");
    saveRejections(file, [r("a"), r("b")]);
    expect(loadRejections(file)).toEqual([r("a"), r("b")]);
  });

  it("막은 글이 사라진 기록은 버린다", () => {
    const kept = pruneRejections([r("a"), r("b", "gone/x")], new Set(["frontend-ai/offline-first-pwa"]));
    expect(kept).toEqual([r("a")]);
  });

  it("새 skip 을 앞에 붙이고 같은 주제 문장은 한 번만", () => {
    const merged = mergeRejections(
      [r("웹 워커 LLM", undefined, "2026-12-20")],
      [{ topicText: "웹 워커 LLM", duplicateOf: "frontend-ai/offline-first-pwa", skipped: true, slug: "s" }, { topicText: "새 주제", duplicateOf: "d/e" }],
      "2026-12-26",
    );
    expect(merged).toEqual([r("웹 워커 LLM", undefined, "2026-12-26"), r("새 주제", "d/e", "2026-12-26")]);
  });

  it("개수 상한을 넘으면 오래된 것부터 버린다", () => {
    const past = Array.from({ length: 5 }, (_, i) => r(`old ${i}`));
    const merged = mergeRejections(past, [{ topicText: "new", duplicateOf: "a/b" }], "2026-12-26", 3);
    expect(merged.map((x) => x.topicText)).toEqual(["new", "old 0", "old 1"]);
  });

  it("기억한 기록은 추천 프롬프트 형식(formatRejectedTopics)에 그대로 들어간다", () => {
    const bySlug = new Map([["frontend-ai/offline-first-pwa", { frontmatter: { title: "오프라인 PWA 소형 LLM" } }]]);
    const text = formatRejectedTopics([r("웹 워커 LLM")], bySlug);
    expect(text).toContain('"웹 워커 LLM" → 기존 "오프라인 PWA 소형 LLM"');
  });
});

describe("추천 프롬프트에 지난 실행 기록이 실린다", () => {
  it("pickGapTopicsByGemini 첫 라운드도 rejected 를 받으면 버려진 주제 절을 넣는다", async () => {
    const { vi } = await import("vitest");
    vi.resetModules();
    const calls = [];
    vi.doMock("../lib/gemini-client.mjs", () => ({
      generateStructured: async ({ prompt }) => { calls.push(prompt); return [{ category: "frontend-ai", topic_text: "x", rationale: "r" }, { category: "frontend-ai", topic_text: "y", rationale: "r" }]; },
      generateText: async () => "",
    }));
    const { pickGapTopicsByGemini } = await import("../generate-lesson.mjs");
    const coverage = { categories: [{ name: "frontend-ai", count: 1, hitRate: null, gapScore: 1, status: "gap" }], gaps: [{ name: "frontend-ai" }] };
    const entries = [{ slug: "frontend-ai/offline-first-pwa", frontmatter: { title: "오프라인 PWA 소형 LLM" } }];
    await pickGapTopicsByGemini(coverage, entries, { rejected: [r("웹 워커 LLM")] });
    expect(calls[0]).toContain("중복으로 버려진 주제 (이번 실행 + 지난 실행)");
    expect(calls[0]).toContain('"웹 워커 LLM" → 기존 "오프라인 PWA 소형 LLM"');
    vi.doUnmock("../lib/gemini-client.mjs");
  });
});
