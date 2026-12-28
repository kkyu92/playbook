import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Upstash 가 응답하지 못할 때 로그인 rate-limit 이 던지지 않고 메모리 제한으로 대체하는지 (cycle 1981).
// 고치기 전: 5xx·한도 초과는 즉시, 접속 거부는 재시도 5회 뒤(약 4초) 예외 → 로그인 라우트 500.
// 무응답은 라이브러리 기본 5초 timeout 이 success:true 로 제한 없이 통과시켰다.

let err500: http.Server;
let hang: http.Server;
let port500 = 0;
let portHang = 0;

beforeAll(async () => {
  err500 = http.createServer((_q, s) => {
    s.writeHead(500, { "content-type": "application/json" });
    s.end('{"error":"ERR max requests limit exceeded"}');
  });
  hang = http.createServer(() => {});
  await new Promise<void>((r) => err500.listen(0, "127.0.0.1", r));
  await new Promise<void>((r) => hang.listen(0, "127.0.0.1", r));
  port500 = (err500.address() as AddressInfo).port;
  portHang = (hang.address() as AddressInfo).port;
});

afterAll(() => {
  err500.close();
  hang.closeAllConnections();
  hang.close();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function load(url: string) {
  vi.stubEnv("KV_REST_API_URL", url);
  vi.stubEnv("KV_REST_API_TOKEN", "test-token");
  vi.resetModules();
  return import("../src/lib/rate-limit");
}

describe("checkRateLimit — Upstash 장애", () => {
  it("Upstash 가 500 을 주면 던지지 않고 메모리 제한을 적용한다 (6번째 시도 차단)", async () => {
    const { checkRateLimit } = await load(`http://127.0.0.1:${port500}`);
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await checkRateLimit("10.0.0.1"));
    expect(results.slice(0, 5).every((r) => r.allowed)).toBe(true);
    expect(results[5].allowed).toBe(false);
    expect(results[5].retryAfter).toBeGreaterThan(0);
  });

  it("Upstash 가 응답하지 않으면 timeout 통과 대신 메모리 제한을 적용한다", async () => {
    const { checkRateLimit } = await load(`http://127.0.0.1:${portHang}`);
    const first = await checkRateLimit("10.0.0.2");
    expect(first.allowed).toBe(true);
    // 메모리 기록이 남았는지: 같은 모듈 인스턴스에서 남은 4번 + 1번 초과
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await checkRateLimit("10.0.0.2"));
    expect(results[4].allowed).toBe(false);
  }, 60_000);
});
