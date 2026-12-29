/**
 * 코드 예제의 종료된 모델 ID 검사 (cycle 1752) — 그대로 실행하면 API 가 404 를 준다.
 *
 * 문법은 맞아서 code-syntax 검사를 통과한다. 생성 모델이 학습 시점의 옛 ID 를 쓰는 것이 원인이라 생성기에서도 거부한다.
 *
 * 출처 (2026-12-17 확인, Claude 현행·임베딩은 2026-12-30 cycle 2009, OpenAI 는 2026-12-30 cycle 2010 재확인 — 손 목록이라 새 세대가 나오면 같이 고친다):
 * - Claude: https://platform.claude.com/docs/en/about-claude/model-deprecations
 * - Gemini: models.list 에 없음 + generateContent 404 실측
 * - OpenAI: https://developers.openai.com/api/docs/deprecations
 *
 * 본문 문장은 보지 않는다 — 과거 모델을 이력으로 언급하는 것은 정상이다.
 */
import { extractCodeBlocks } from "./code-syntax.mjs";

// ID 뒤에 -·.·글자가 이어지면 다른 모델이다 (gemini-pro vs gemini-pro-latest, gpt-4 vs gpt-4.1)
const END = "(?![\\w-]|\\.\\d)";
const START = "(?<![\\w-])";
// 클라우드 표기 (cycle 1988): Bedrock 은 끝에 -v1:0, Vertex 는 -v2@날짜 를 붙인다 — 모델은 같고 종료도 같다.
// 이 접미사를 몰라 END 에서 막혀 anthropic.claude-3-5-sonnet-20240620-v1:0 같은 ID 가 통과했다.
const PROVIDER_SUFFIX = "(?:-v\\d+(?::\\d+)?)?";
// body 를 묶는다 — 최상위 | 가 있으면 START·END 가 첫·끝 대안에만 붙는다 (cycle 2010)
const rule = (body, replacement, shutdown) => ({ re: new RegExp(START + "(?:" + body + ")" + PROVIDER_SUFFIX + END, "g"), replacement, shutdown });

export const RETIRED_MODELS = [
  rule("claude-(?:3-opus|opus-4(?:-[01])?|2(?:\\.[01])?|v[12])(?:-\\d{8}|-latest)?", "claude-opus-5-6"),
  rule("claude-(?:3(?:[-.][57])?-sonnet|sonnet-4(?:-[05])?)(?:-\\d{8}|-latest)?", "claude-sonnet-5-6"),
  rule("claude-(?:3(?:[-.]5)?-haiku|instant[\\w.-]*)(?:-\\d{8}|-latest)?", "claude-haiku-5-5"),
  // 지어낸 순서 (claude-5-fable, claude-3-fable-5-1-...) — 실제 ID 는 claude-fable-5-2 처럼 이름이 버전 앞에 온다
  rule("claude-\\d[\\d.-]*-(?:fable|mythos)[\\w.-]*", "claude-fable-5-2"),
  rule("claude-[4-9](?:[.-]\\d)?-(?:opus|sonnet|haiku)(?:-\\d{8})?", "claude-<이름>-<버전> 순서의 실제 ID"),
  // 1.0·1.5·2.0 세대는 -exp·-preview·-thinking 같은 변형도 전부 종료됐다 (cycle 1988) — 세대 뒤 조각을 모두 받는다
  rule("gemini-(?:1\\.[05]-pro(?:-[a-z0-9]+)*|pro(?:-\\d{3}|-vision)?)", "gemini-pro-latest"),
  rule("gemini-(?:1\\.5|2\\.0)-flash(?:-[a-z0-9]+)*", "gemini-flash-latest"),
  // 임베딩 (cycle 2009): Gemini API models.list 에 없고 embedContent 404 실측. 앞의 (?<![\w-]) 덕에 gemini-embedding-001 은 안 걸린다.
  // text-embedding-005·text-multilingual-embedding-002 는 Vertex 전용 ID 라 Gemini API 404 만으로 종료 판정하지 않는다
  rule("(?:text-embedding-004|embedding-001)", "gemini-embedding-001"),
  rule("gpt-3\\.5-turbo(?:-instruct|-16k)?(?:-\\d{4})?", "gpt-5.6-terra"),
  rule("gpt-4(?:-turbo(?:-preview)?|-32k|-vision-preview)?(?:-\\d{4}(?:-\\d{2}-\\d{2})?)?(?:-preview)?", "gpt-5.6-sol"),
  rule("gpt-4o-2024-05-13", "gpt-5.6-sol"),
  rule("gpt-4\\.1-nano(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6-luna"),
  // 따옴표 안만 본다 — o1·o3 는 변수명으로도 쓰인다
  rule("(?<=[\"'`/])o(?:1(?:-pro|-mini|-preview)?|3(?:-mini|-pro|-deep-research)?|4-mini)(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6.2-sol"),
  // OpenAI 2026-07~12 종료분 (cycle 2010 — deprecations 표 대조, 목록이 2026-10 이전 종료분에서 멈춰 있었다).
  // gpt-5 뒤에 .숫자가 오면 다른 모델이다 (gpt-5.6-sol 은 현행) — END 가 막는다
  rule("gpt-5(?:-(?:pro|chat-latest|codex))?(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6.2-sol"),
  rule("gpt-5-mini(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6.1-terra"),
  rule("gpt-5-nano(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6-luna"),
  rule("gpt-5\\.(?:[123]-chat-latest|1-codex(?:-max|-mini)?|2-codex)", "gpt-5.6-sol"),
  rule("(?:computer-use-preview|gpt-4o(?:-mini)?-search-preview)(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-5.6-terra"),
  rule("gpt-4o(?:-mini)?-(?:realtime|audio)-preview(?:-\\d{4}-\\d{2}-\\d{2})?|gpt-(?:realtime|audio)-mini-2025-10-06", "gpt-realtime-2.1 / gpt-audio-1.5"),
  rule("dall-e-[23]|gpt-image-1(?:-mini|\\.5(?:-\\d{4}-\\d{2}-\\d{2})?)?|chatgpt-image-latest", "gpt-image-2.6-flare"),
  rule("text-moderation-(?:\\d{3}|stable|latest)", "omni-moderation-latest"),
  rule("(?:babbage|davinci)-002", "gpt-5.6-terra"),
];

/**
 * 종료가 예고된 모델 — 생성기와 활성 글 검사(vitest) 모두 거부한다 (cycle 1759 에 활성 글 교체 완료).
 * 항목을 추가하면 활성 글도 같은 커밋에서 고칠 것. 날짜로 자동 실패하게 하지 않는다 (코드를 안 바꿨는데 CI 가 깨지는 날이 생긴다).
 */
export const RETIRING_MODELS = [
  rule("gpt-4o(?:-mini)?(?:-2024-\\d{2}-\\d{2})?", "gpt-6-luna", "2027-01-14"),
  rule("gpt-4\\.1(?:-mini)?(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6-luna", "2027-01-14"),
  rule("claude-opus-4-5(?:-\\d{8})?", "claude-opus-5-6", "2027-01-22"),
  // OpenAI 음성·이미지·구형 5.x (cycle 2010 — 활성 글 사용 0건 확인 후 추가)
  rule("tts-1(?:-hd)?|gpt-4o-mini-tts(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-realtime-2.1-mini (/v1/audio/speech 로는 못 부름)", "2027-01-06"),
  rule("gpt-(?:realtime|audio)(?:-mini)?(?:-\\d{4}-\\d{2}-\\d{2})?|gpt-4o(?:-mini)?-(?:realtime|audio)", "gpt-realtime-2.1 / gpt-audio-1.5", "2027-01-20"),
  rule("gpt-image-2(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-image-2.6-flare", "2027-02-10"),
  rule("whisper-1|gpt-4o(?:-mini)?-transcribe(?:-diarize|-\\d{4}-\\d{2}-\\d{2})?", "gpt-transcribe", "2027-02-26"),
  rule("gpt-5\\.1(?:-\\d{4}-\\d{2}-\\d{2})?|gpt-5\\.3-codex", "gpt-6.2-sol", "2027-04-01"),
  rule("gpt-5\\.4-nano(?:-\\d{4}-\\d{2}-\\d{2})?", "gpt-6-luna", "2027-04-01"),
];

/**
 * SDK 에서 사라진 호출 (cycle 1759) — 문법은 맞지만 import 나 호출에서 실패한다.
 * langchain 1.7.0 · langchain-openai 1.8.10 · tiktoken 0.14.0 · tenacity 에서 실측.
 */
const REMOVED_APIS = [
  [/^\s*from langchain\.(?:text_splitter|schema|callbacks|prompts|chains|retrievers|llms|chat_models|embeddings|vectorstores|document_loaders|memory)\b/, "LangChain 1.x 에 없는 경로 → langchain_core / langchain_classic / langchain_text_splitters / langchain_openai"],
  [/^\s*from langchain\.agents import .*\b(?:AgentExecutor|create_(?:react|openai\w*|tool_calling)_agent|initialize_agent)\b/, "LangChain 1.x 의 langchain.agents 에 없음 → langchain_classic.agents"],
  [/^\s*from langchain import hub\b/, "LangChain 1.x 에 없음 → from langchain_classic import hub"],
  [/\bopenai\.(?:Chat)?Completion\.create\b/, "openai 1.0 에서 제거 → client.chat.completions.create"],
  [/(?<![\w.])OpenAI\((?=[^)]*\b(?:temperature|openai_api_key)\s*=)(?![^)]*\bmodel(?:_name)?\s*=)/, "모델을 지정하지 않은 LangChain OpenAI() 의 기본값은 종료된 gpt-3.5-turbo-instruct → ChatOpenAI(model=...)"],
  [/(?<![\w.])ChatOpenAI\((?![^)]*\bmodel(?:_name)?\s*=)[^)]*\)/, "모델을 지정하지 않은 ChatOpenAI() 의 기본값은 종료된 gpt-3.5-turbo → model=... 지정"],
  [/\bgoogle\.generativeai\b|\bgoogle-generativeai\b|@google\/generative-ai\b/, "지원이 끝난 Gemini SDK → google-genai (from google import genai) / @google/genai"],
];

/**
 * google-genai 3.x 의 기본 API 버전은 v1 인데 -latest 별칭과 캐시 API 는 v1beta 에만 있다 → 지정하지 않으면 404.
 * google-genai · @google/genai 3.11.1 로 실제 API 를 호출해 확인 (2026-12-17, cycle 1760).
 */
const GENAI_SDK = /\bfrom google import genai\b|\bgoogle\.genai\b|@google\/genai\b/;
const V1BETA_ONLY = /["'`]gemini-(?:pro|flash|flash-lite)-latest["'`]|\bcaches\.create\b/;

/** 생성 프롬프트에 넣는 현행 ID */
export const CURRENT_MODEL_IDS =
  "Claude: claude-opus-5-6 / claude-sonnet-5-6 / claude-haiku-5-5, Gemini: gemini-pro-latest / gemini-flash-latest / gemini-embedding-001 (임베딩), OpenAI: gpt-6-luna / gpt-6.2-sol";

/**
 * 현행 Claude 는 thinking 이 기본이라 content[0] 이 thinking 블록일 수 있다 → .text 접근이 실패한다.
 * 응답 변수명은 제각각이라 anthropic 을 쓰는 블록의 content[0].text 를 전부 본다.
 */
const FIRST_BLOCK_TEXT = /\bcontent(?:\[0\]\.text\b|["']\]\[0\]\[["']text["']\])/;

/**
 * @param {string} body - 본문 (frontmatter 제외)
 * @param {{ includeRetiring?: boolean }} [options]
 * @returns {Array<{ line: number, message: string }>} line 은 본문 기준 1-based
 */
export function findRetiredModelUsage(body, { includeRetiring = false } = {}) {
  const rules = includeRetiring ? [...RETIRED_MODELS, ...RETIRING_MODELS] : RETIRED_MODELS;
  const found = [];
  for (const block of extractCodeBlocks(body)) {
    const usesClaude = /anthropic|claude/i.test(block.code);
    const needsV1beta = GENAI_SDK.test(block.code) && !block.code.includes("v1beta");
    for (const [k, text] of block.code.split("\n").entries()) {
      const line = block.line + k + 1;
      for (const { re, replacement, shutdown } of rules) {
        for (const [id] of text.matchAll(re)) {
          found.push({ line, message: `${shutdown ? `${shutdown} 종료 예정인` : "종료된"} 모델 ID ${id} → ${replacement}` });
        }
      }
      for (const [re, message] of REMOVED_APIS) if (re.test(text)) found.push({ line, message });
      if (needsV1beta && V1BETA_ONLY.test(text)) {
        found.push({ line, message: 'gemini -latest 별칭·캐시 API 는 v1beta 에만 있음 → genai.Client(http_options={"api_version": "v1beta"})' });
      }
      if (usesClaude && FIRST_BLOCK_TEXT.test(text)) {
        found.push({ line, message: 'content[0].text 는 thinking 블록에서 실패 → type 이 "text" 인 블록을 골라 읽기' });
      }
    }
  }
  return found;
}
