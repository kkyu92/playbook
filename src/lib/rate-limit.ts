import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const REDIS_URL = process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN;

let upstashLimiter: Ratelimit | null = null;
if (REDIS_URL && REDIS_TOKEN) {
  upstashLimiter = new Ratelimit({
    redis: new Redis({ url: REDIS_URL, token: REDIS_TOKEN }),
    limiter: Ratelimit.slidingWindow(MAX_ATTEMPTS, "15 m"),
    analytics: true,
    prefix: "playbook:auth",
    // 라이브러리 기본 5초. 정상 응답은 수십 ms 라 2초면 충분하고, 넘으면 아래 메모리 제한으로 넘어간다
    timeout: 2000,
  });
} else if (process.env.NODE_ENV === "production") {
  // Serverless multi-instance 우회 가능 — Marketplace 통해 Upstash Redis 연동 필요
  console.warn("[rate-limit] KV not configured — falling back to in-memory (per-instance bypass possible)");
}

const inMemoryAttempts = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(ip: string): Promise<{
  allowed: boolean;
  retryAfter?: number;
}> {
  if (upstashLimiter) {
    // Upstash 가 응답 못 하면 메모리 제한으로 대체한다. 그냥 던지면 로그인 자체가 500 으로 막히고
    // (접속 거부 = 재시도 5회 후 약 4초, 한도 초과·5xx = 즉시), 라이브러리 timeout 은
    // success:true 로 제한 없이 통과시킨다.
    try {
      const { success, reset, reason } = await upstashLimiter.limit(ip);
      if (reason !== "timeout") {
        if (success) return { allowed: true };
        return { allowed: false, retryAfter: Math.ceil((reset - Date.now()) / 1000) };
      }
      console.warn("[rate-limit] Upstash timeout — in-memory fallback");
    } catch (err) {
      console.error("[rate-limit] Upstash failed — in-memory fallback:", err instanceof Error ? err.message : err);
    }
  }

  return checkInMemory(ip);
}

function checkInMemory(ip: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const entry = inMemoryAttempts.get(ip);

  if (!entry || now > entry.resetAt) {
    inMemoryAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }

  entry.count++;
  if (entry.count > MAX_ATTEMPTS) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}
