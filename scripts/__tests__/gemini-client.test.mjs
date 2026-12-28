import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

// cycle 1974: 재시도해도 결과가 같은 오류(400/403/404/프롬프트 차단)까지 5회 × 키 수만큼 backoff 해
// 키 2개 기준 대기 440s — notify-workers 작업 제한 5분을 넘겼다. 실제 SDK 를 fetch 단에서 흉내 낸다.

const J = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const RESPONSES = {
  ok: () => J(200, { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "[1]" }] } }] }),
  400: () => J(400, { error: { code: 400, message: "Invalid JSON payload", status: "INVALID_ARGUMENT" } }),
  "400key": () => J(400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }),
  403: () => J(403, { error: { code: 403, message: "Permission denied", status: "PERMISSION_DENIED" } }),
  404: () => J(404, { error: { code: 404, message: "models/x is not found", status: "NOT_FOUND" } }),
  block: () => J(200, { promptFeedback: { blockReason: "SAFETY" } }),
  503: () => J(503, { error: { code: 503, message: "overloaded", status: "UNAVAILABLE" } }),
};

let mod;
let queue;
let calls;
let slept;
const realSetTimeout = globalThis.setTimeout;

beforeAll(async () => {
  process.env.GEMINI_API_KEY = "test-key-1";
  process.env.GEMINI_API_KEY_FALLBACK = "test-key-2";
  delete process.env.GEMINI_API_KEY_FALLBACK_2;
  delete process.env.GEMINI_API_KEY_FALLBACK_3;
  mod = await import("../lib/gemini-client.mjs");
});

beforeEach(() => {
  calls = 0;
  slept = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "setTimeout").mockImplementation((fn, ms) => {
    slept += ms;
    return realSetTimeout(fn, 0);
  });
  vi.stubGlobal("fetch", async () => {
    calls++;
    const key = queue.length > 1 ? queue.shift() : queue[0];
    return RESPONSES[key]();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const run = () =>
  mod.generateStructured({ prompt: "x", responseSchema: { type: "ARRAY", items: { type: "NUMBER" } } });

describe("generateStructured — 재시도 무의미한 오류", () => {
  it("정상 응답은 1회 호출로 끝난다", async () => {
    queue = ["ok"];
    await expect(run()).resolves.toEqual([1]);
    expect(calls).toBe(1);
  });

  it.each(["400", "404", "block"])("%s 는 대기·키 전환 없이 즉시 실패한다", async (k) => {
    queue = [k];
    await expect(run()).rejects.toThrow(/재시도 무의미/);
    expect(calls).toBe(1);
    expect(slept).toBe(0);
  });

  it.each(["403", "400key"])("%s 는 대기 없이 다음 키로 넘어간다", async (k) => {
    queue = [k, "ok"];
    await expect(run()).resolves.toEqual([1]);
    expect(calls).toBe(2);
    expect(slept).toBe(0);
  });

  it("모든 키가 거부하면 대기 없이 실패한다", async () => {
    queue = ["403"];
    await expect(run()).rejects.toThrow(/keys rejected/);
    expect(calls).toBe(2);
    expect(slept).toBe(0);
  });

  it("503 같은 일시 오류는 backoff 재시도를 유지한다", async () => {
    queue = ["503", "ok"];
    await expect(run()).resolves.toEqual([1]);
    expect(calls).toBe(2);
    expect(slept).toBe(10_000);
  });
});

describe("generateStructured — 5xx 는 키를 바꾸지 않는다 (cycle 1975)", () => {
  it("503 이 계속되면 첫 키에서 5회·대기 220s 후 실패한다 (이전: 키마다 반복)", async () => {
    queue = ["503"];
    await expect(run()).rejects.toThrow(/서버 오류가 5회/);
    expect(calls).toBe(5);
    expect(slept).toBe(220_000);
  });

  it("429 분당 한도는 5회 소진 뒤 다음 키로 넘어간다", async () => {
    RESPONSES[429] = () => J(429, { error: { code: 429, message: "Resource exhausted", status: "RESOURCE_EXHAUSTED" } });
    queue = ["429", "429", "429", "429", "429", "ok"];
    await expect(run()).resolves.toEqual([1]);
    expect(calls).toBe(6);
  });
});
