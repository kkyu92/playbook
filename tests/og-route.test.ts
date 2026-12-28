import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from "vitest";
import net from "node:net";
import { loadOgFont, resetOgFontCacheForTest, OG_FONT_TIMEOUT_MS } from "@/lib/og-font";

// cycle 1982 실측: OG 라우트가 Google Fonts 를 요청마다 상한 없이 받았고 (단일 TTF 6.2MB),
// ?category=constructor 같은 프로토타입 키는 렌더를 500 으로 끊었다.
// 무응답은 accept 만 하고 답하지 않는 실제 서버로 재현한다. 상한만 50ms 로 줄인다.
let server: net.Server;
let port = 0;
const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout.bind(AbortSignal);

beforeAll(async () => {
  server = net.createServer(() => {});
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as net.AddressInfo).port;
});
afterAll(() => server.close());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetOgFontCacheForTest();
});

describe("OG 글꼴 로딩", () => {
  it("상한은 크롤러가 포기하기 전(10s 미만)", () => {
    expect(OG_FONT_TIMEOUT_MS).toBeLessThan(10_000);
  });

  it("Google 무응답이면 상한에서 끊고 undefined (기본 글꼴로 진행)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => realTimeout(50));
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => realFetch(`http://127.0.0.1:${port}/`, init)));
    const t0 = Date.now();
    expect(await loadOgFont()).toBeUndefined();
    expect(Date.now() - t0).toBeLessThan(5_000);
  });

  it("CSS 응답이 실패 상태면 글꼴 fetch 를 하지 않는다", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = vi.fn(async () => new Response("err", { status: 500 }));
    vi.stubGlobal("fetch", f);
    expect(await loadOgFont()).toBeUndefined();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("성공은 재사용, 실패는 다음 요청이 다시 시도", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let fail = true;
    const f = vi.fn(async (url: string) => {
      if (fail) return new Response("x", { status: 503 });
      return String(url).includes("css2")
        ? new Response("src: url(https://fonts.gstatic.com/a.ttf) format('truetype');")
        : new Response(new Uint8Array([1, 2, 3]));
    });
    vi.stubGlobal("fetch", f);
    expect(await loadOgFont()).toBeUndefined();
    await Promise.resolve();
    fail = false;
    const font = await loadOgFont();
    expect(font?.byteLength).toBe(3);
    const calls = f.mock.calls.length;
    await loadOgFont();
    expect(f.mock.calls.length).toBe(calls);
  });
});

describe("OG 라우트 카테고리 조회", () => {
  it("프로토타입 키도 200 PNG", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const { GET } = await import("@/app/api/og/route");
    const { NextRequest } = await import("next/server");
    for (const c of ["constructor", "toString", "__proto__", "infrastructure"]) {
      const res = await GET(new NextRequest(`http://localhost/api/og?title=abc&category=${c}`));
      const buf = new Uint8Array(await res.arrayBuffer());
      expect(res.status, c).toBe(200);
      expect(buf.length, c).toBeGreaterThan(1000);
    }
  }, 30_000);
});
