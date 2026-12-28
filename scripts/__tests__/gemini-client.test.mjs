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
let signals;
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
  signals = [];
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "setTimeout").mockImplementation((fn, ms) => {
    slept += ms;
    return realSetTimeout(fn, 0);
  });
  vi.stubGlobal("fetch", async (_url, opts = {}) => {
    calls++;
    signals.push(opts.signal);
    const key = queue.length > 1 ? queue.shift() : queue[0];
    if (key === "hang") {
      // 응답 없는 연결: signal 이 끊어 줄 때까지 대기 (signal 없으면 영원히)
      return new Promise((_, reject) => opts.signal?.addEventListener("abort", () => reject(opts.signal.reason)));
    }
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

describe("generateStructured — 요청 1회 상한 (cycle 1976)", () => {
  beforeEach(() => {
    process.env.GEMINI_REQUEST_TIMEOUT_MS = "30";
  });
  afterEach(() => {
    delete process.env.GEMINI_REQUEST_TIMEOUT_MS;
  });

  it("모든 요청에 중단 signal 을 붙인다 (이전: signal 없음 → 무응답이면 300s × 5회)", async () => {
    queue = ["ok"];
    await run();
    expect(signals[0]).toBeInstanceOf(AbortSignal);
  });

  it("무응답이 2번 이어지면 키 전환 없이 포기한다", async () => {
    queue = ["hang"];
    await expect(run()).rejects.toThrow(/요청 상한 0.03s 를 2회 넘김/);
    expect(calls).toBe(2);
    expect(slept).toBe(10_000);
  });

  it("무응답 1번 뒤 응답이 오면 성공한다", async () => {
    queue = ["hang", "ok"];
    await expect(run()).resolves.toEqual([1]);
    expect(calls).toBe(2);
  });

  it("기본 상한은 120s, 잘못된 값이면 기본값", () => {
    delete process.env.GEMINI_REQUEST_TIMEOUT_MS;
    expect(mod.requestTimeoutMs()).toBe(120_000);
    process.env.GEMINI_REQUEST_TIMEOUT_MS = "abc";
    expect(mod.requestTimeoutMs()).toBe(120_000);
  });

  it("상한 초과는 server 로 분류된다", () => {
    const e = new Error("Error fetching from https://x: The operation was aborted due to timeout");
    expect(mod.classifyGeminiError(e)).toBe("server");
  });
});
