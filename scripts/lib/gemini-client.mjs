/**
 * Gemini client helper.
 * - Multi-key support: GEMINI_API_KEY (primary) + GEMINI_API_KEY_FALLBACK
 *   + GEMINI_API_KEY_FALLBACK_2 + GEMINI_API_KEY_FALLBACK_3 (최대 4개 계정)
 * - gemini-2.5-flash 단일 모델 사용
 *   (과거 2.0-flash fallback 제거 — 2026-04 신규 계정은 2.0-flash free tier quota 0
 *    할당받음. Google 의 legacy 모델 sunset 정책. 구식 모델 유지 = 신규 키 호환성 손실.)
 * - 5회 시도, 4 backoff 구간 (attempt 0-3): 10s → 30s → 60s → 120s; attempt 4 = key 전환 or throw
 * - responseSchema 기반 JSON 강제 (Zod retry loop 대체)
 * - Daily quota 감지 시 즉시 다음 key 전환 (backoff 낭비 차단)
 *
 * prompt injection 방어: callers 가 RSS/external body 포함 시
 * <<<BEGIN_EXTERNAL>>>...<<<END_EXTERNAL>>> delimiter + system role 명시.
 */
import { GoogleGenerativeAI } from "@google/generative-ai";

const MODEL = "gemini-2.5-flash";
const BACKOFFS = [10, 30, 60, 120];

/**
 * 요청 1회 상한 (cycle 1976). SDK 는 상한을 안 주면 fetch 에 signal 을 붙이지 않아, 응답 없는 연결을
 * Node fetch 기본 헤더 대기 300s 까지 붙잡는다 → 5회 재시도면 호출 1번이 25분+, scout 단계 제한 15분을 혼자 다 쓴다.
 * 120s = daily-ingest 최근 12회 실측 단일 호출 최대 ≈38s 의 3배. GEMINI_REQUEST_TIMEOUT_MS 로 조정.
 * SDK 의 requestOptions.timeout 은 쓰지 않는다 — 내부 setTimeout 을 해제하지 않아 호출이 끝나도 프로세스 종료가 상한만큼 늦어진다.
 * AbortSignal.timeout 타이머는 이벤트 루프를 붙잡지 않는다.
 */
const DEFAULT_REQUEST_TIMEOUT_MS = 120_000;
/** 같은 호출에서 상한 초과가 이만큼 이어지면 재시도 없이 포기 (최악 120+10+120 = 250s). */
const MAX_TIMEOUTS_PER_CALL = 2;

export function requestTimeoutMs() {
  const v = Number(process.env.GEMINI_REQUEST_TIMEOUT_MS);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_REQUEST_TIMEOUT_MS;
}

/** AbortSignal.timeout 발 중단인지 — SDK 는 TimeoutError 를 일반 GoogleGenerativeAIError 로 감싸 메시지에만 남긴다. */
export function isRequestTimeout(err) {
  if (err?.name === "TimeoutError" || err?.cause?.name === "TimeoutError") return true;
  return /TimeoutError|operation was aborted due to timeout|Request aborted/i.test(String(err?.message || err));
}

/**
 * 등록된 key 순서대로 client 객체 배열 생성.
 * Primary 없으면 throw. Fallback key 들은 있는 만큼 로드.
 * 중복 값 (복붙 실수 방어) 은 skip.
 *
 * 지원 env: GEMINI_API_KEY, GEMINI_API_KEY_FALLBACK, _FALLBACK_2, _FALLBACK_3
 */
let _clients = null;
function buildClients() {
  if (_clients) return _clients;
  const primary = process.env.GEMINI_API_KEY;
  if (!primary) throw new Error("GEMINI_API_KEY not set");

  const clients = [{ label: "primary", client: new GoogleGenerativeAI(primary) }];
  const seen = new Set([primary]);

  const candidates = [
    ["fallback", process.env.GEMINI_API_KEY_FALLBACK],
    ["fallback_2", process.env.GEMINI_API_KEY_FALLBACK_2],
    ["fallback_3", process.env.GEMINI_API_KEY_FALLBACK_3],
  ];
  for (const [label, value] of candidates) {
    if (value && !seen.has(value)) {
      clients.push({ label, client: new GoogleGenerativeAI(value) });
      seen.add(value);
    }
  }
  _clients = clients;
  return _clients;
}


/**
 * Daily quota 소진 여부 감지.
 * Per-minute quota (backoff 후 복구) 와 구분 — 전자만 즉시 fallback 전환.
 *
 * 힌트:
 *   - `limit: 0` 리터럴 (Google 이 daily cap 소진 시 이 형태로 응답)
 *   - `PerDay` (quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier)
 */
export function isDailyQuotaError(err) {
  const msg = String(err?.message || err);
  return /limit:\s*0/.test(msg) || /PerDay/i.test(msg);
}

/**
 * 재시도해도 결과가 같은 오류 분류 (cycle 1974).
 * 모든 오류를 5회 × 키 수만큼 backoff 하면 키 2개만으로 대기 440s — notify-workers 작업 제한 5분을 넘겨
 * 태깅 실패가 알림 채널 전체를 끊었다 (continue-on-error 는 job timeout 을 못 막음).
 *
 *   "fatal" — 다른 키로도 같다: 400 (키 오류 제외), 404 (모델 없음), 프롬프트 자체 차단 → 즉시 throw
 *   "key"   — 이 키만의 문제: 401, 403, 400 API key invalid → backoff 없이 다음 키
 *   "server"— 5xx: 모델 쪽 과부하라 키를 바꿔도 같다 → 이 키에서 backoff 재시도만, 소진되면 throw (cycle 1975)
 *   "retry" — 그 외 (429 분당 한도, 네트워크, 파싱·검증 실패, finishReason 중단)
 *
 * cycle 1975: 503 이 계속되면 키 3개 × 5회 = 15회 시도·대기 660s 가 호출 1번 몫이었다. daily-ingest 는 호출이
 * 6번 넘게 이어져 작업 제한 45분을 넘길 수 있고, 그러면 PR 생성·실패 알림 단계까지 잘린다. 키당 220s 로 줄인다.
 */
export function classifyGeminiError(err) {
  const status = typeof err?.status === "number" ? err.status : undefined;
  const msg = String(err?.message || err);
  // 요청 상한 초과 = 모델 쪽 무응답. 키를 바꿔도 같다 (cycle 1976)
  if (isRequestTimeout(err)) return "server";
  if (status === 401 || status === 403) return "key";
  if (status === 400) return /API[ _]?key/i.test(msg) ? "key" : "fatal";
  if (status === 404) return "fatal";
  if (status >= 500) return "server";
  if (err?.response?.promptFeedback?.blockReason) return "fatal";
  return "retry";
}

/**
 * Gemini 호출 + retry + JSON parse. Key/Model fallback 내장.
 *
 * 전환 우선순위:
 *   1. Daily quota 감지 → 즉시 다음 key 전환 (backoff skip)
 *   2. Attempt 4 (마지막) 실패 → 다음 key 전환, 없으면 throw
 *   3. 그 외 → backoff 후 재시도
 *
 * @param {object} opts
 * @param {string} opts.prompt
 * @param {object} [opts.responseSchema] — Gemini responseSchema (JSON 강제)
 * @param {(text: string) => any} [opts.parse] — responseSchema 없을 때 파싱 함수
 * @param {(parsed: any) => boolean | string} [opts.validate] — 파싱 후 추가 검증
 * @returns {Promise<any>}
 */
export async function generateStructured({ prompt, responseSchema, parse, validate }) {
  const clients = buildClients();
  const timeoutMs = requestTimeoutMs();
  let lastErr;
  let timeouts = 0;

  for (let keyIdx = 0; keyIdx < clients.length; keyIdx++) {
    const { client, label } = clients[keyIdx];
    const hasMoreKeys = keyIdx < clients.length - 1;

    const config = { model: MODEL };
    if (responseSchema) {
      config.generationConfig = {
        responseMimeType: "application/json",
        responseSchema,
      };
    }
    const model = client.getGenerativeModel(config);

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const result = await model.generateContent(prompt, { signal: AbortSignal.timeout(timeoutMs) });
        // 토큰 한도 등으로 중단된 응답은 파싱이 돼도 본문이 잘려 있음 → 재시도 (cycle 1669: 잘린 entry 77건 누적)
        const finishReason = result.response.candidates?.[0]?.finishReason;
        if (finishReason && finishReason !== "STOP") {
          throw new Error(`응답 중단 (finishReason=${finishReason}) — 잘린 출력 폐기`);
        }
        let text = result.response.text().trim();

        if (!responseSchema) {
          text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
        }

        const parsed = parse ? parse(text) : JSON.parse(text);

        if (validate) {
          const v = validate(parsed);
          if (v !== true) {
            throw new Error(`Validation failed: ${typeof v === "string" ? v : "invalid"}`);
          }
        }

        return parsed;
      } catch (err) {
        lastErr = err;
        console.warn(`⚠️  [${label}] Attempt ${attempt + 1} (${MODEL}) failed: ${(err.message || "").slice(0, 300)}`);

        const kind = classifyGeminiError(err);
        if (isRequestTimeout(err) && ++timeouts >= MAX_TIMEOUTS_PER_CALL) {
          throw new Error(`요청 상한 ${timeoutMs / 1000}s 를 ${timeouts}회 넘김 — 모델 무응답, 재시도 중단 (cycle 1976)`);
        }
        if (kind === "fatal") {
          throw new Error(`재시도 무의미한 오류 (status=${err?.status ?? "-"}) — ${err.message}`);
        }
        if (kind === "key") {
          if (hasMoreKeys) {
            console.log(`   🔑 [${label}] 키 거부 (status=${err?.status}) → fallback key 로 전환`);
            break;
          }
          throw new Error(`All ${clients.length} keys rejected (model: ${MODEL}) — ${err.message}`);
        }

        // Daily quota 감지 → 즉시 다음 key 전환 (backoff 무의미)
        if (hasMoreKeys && isDailyQuotaError(err)) {
          console.log(`   🔑 [${label}] daily quota 소진 → fallback key 로 전환`);
          break;
        }

        // 마지막 attempt 처리
        if (attempt === 4) {
          if (hasMoreKeys && kind !== "server") {
            console.log(`   🔑 [${label}] 5 attempts 소진 → fallback key 로 전환`);
            break;
          }
          if (kind === "server") {
            throw new Error(`서버 오류가 5회 이어짐 (status=${err.status}, 키 전환 무의미) — ${err.message}`);
          }
          throw new Error(`All ${clients.length} keys exhausted (model: ${MODEL}) — ${err.message}`);
        }

        const wait = BACKOFFS[attempt];
        console.log(`   ⏳ ${wait}s 대기 후 재시도...`);
        await new Promise((r) => setTimeout(r, wait * 1000));
      }
    }
  }

  throw new Error(`All keys exhausted — ${lastErr?.message || "unknown"}`);
}

/**
 * RSS body 처럼 외부 입력을 포함하는 프롬프트를 안전하게 감쌈.
 * prompt injection 방어 — LLM 이 body 속 명령을 지시로 오인하지 않도록.
 */
export function wrapExternalContent(content, label = "RSS") {
  return `<<<BEGIN_${label}>>>\n${content}\n<<<END_${label}>>>`;
}
