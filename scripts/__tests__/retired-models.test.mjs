/**
 * 종료된 모델 ID 검사 (cycle 1752) — 활성 글 예제가 404 나는 모델을 부르는데 문법 검사는 통과하던 사각지대.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import matter from "gray-matter";
import { findRetiredModelUsage, CURRENT_MODEL_IDS } from "../lib/retired-models.mjs";
import { findMdxFiles } from "../lib/fs-helpers.mjs";

const py = (code) => "본문\n\n```python\n" + code + "\n```\n";
const hits = (code, opts) => findRetiredModelUsage(py(code), opts);

describe("findRetiredModelUsage", () => {
  it.each([
    "claude-3-opus-20240229", "claude-3-opus", "claude-3-5-sonnet-20240620", "claude-3.5-sonnet", "claude-3-7-sonnet-latest",
    "claude-3-haiku-20240307", "claude-sonnet-4-20250514", "claude-sonnet-4-5-20250929", "claude-opus-4-1-20250805", "claude-2.1",
    "claude-5-fable", "claude-3-fable-5-1-202607xx", "claude-5-sonnet",
    "gemini-pro", "gemini-1.5-pro-002", "gemini-1.5-pro-latest", "gemini-1.5-flash", "gemini-2.0-flash",
    "gpt-4", "gpt-4-turbo", "gpt-4-0613", "gpt-4-1106-preview", "gpt-3.5-turbo", "gpt-3.5-turbo-instruct", "gpt-4o-2024-05-13",
    "gpt-4.1-nano", "o1", "o3-mini", "o3", "o4-mini-2025-04-16",
    // 클라우드 표기·변형 (cycle 1988) — 같은 모델인데 접미사 때문에 빠졌다
    "anthropic.claude-3-5-sonnet-20240620-v1:0", "us.anthropic.claude-3-haiku-20240307-v1:0", "claude-3-5-sonnet-v2@20241022",
    "anthropic.claude-v2:1", "claude-v2", "gemini-2.0-flash-exp", "gemini-1.5-pro-exp-0827", "gemini-2.0-flash-thinking-exp-01-21",
    "gemini-2.0-flash-lite-preview-02-05", "gemini-pro-vision", "gpt-4-vision-preview",
    // Gemini 임베딩 (cycle 2009) — embedContent 404 실측
    "text-embedding-004", "models/text-embedding-004", "embedding-001", "models/embedding-001",
    // OpenAI 2026-07~12 종료분 (cycle 2010 — deprecations 표 대조)
    "gpt-5", "gpt-5-2025-08-07", "gpt-5-mini", "gpt-5-nano-2025-08-07", "gpt-5-pro", "gpt-5-chat-latest", "gpt-5-codex",
    "gpt-5.1-codex-max", "gpt-5.2-chat-latest", "gpt-5.2-codex", "o3-pro", "o3-deep-research", "computer-use-preview",
    "gpt-4o-search-preview-2025-03-11", "gpt-4o-realtime-preview", "gpt-4o-mini-audio-preview", "dall-e-3", "dall-e-2",
    "gpt-image-1", "gpt-image-1.5", "gpt-image-1-mini", "text-moderation-latest", "davinci-002",
  ])("%s 는 잡는다", (id) => {
    expect(hits(`model = "${id}"`)).toHaveLength(1);
  });

  it.each([
    "claude-opus-5-5", "claude-opus-4-8", "claude-sonnet-4-6", "claude-haiku-4-5", "claude-opus-4-5",
    "gemini-pro-latest", "gemini-flash-latest", "gemini-2.5-flash", "gemini-3.8-flash", "gpt-4.1", "gpt-4o", "gpt-4o-mini", "gpt-5.6-sol", "gpt-6-luna", "gpt-6.2-sol", "foo-o3",
    "anthropic.claude-sonnet-4-6-v1:0", "us.anthropic.claude-haiku-4-5-20251001-v1:0", "claude-opus-5-5@20261101", "gemini-2.5-flash-preview-05-20",
    "claude-opus-5-6", "claude-sonnet-5-6", "gemini-embedding-001", "models/gemini-embedding-001", "gemini-embedding-2", "text-embedding-005", "text-embedding-3-small",
    "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.5", "gpt-6.1-terra", "gpt-image-2.6-flare", "gpt-realtime-2.1", "gpt-realtime-2.1-mini",
    "gpt-audio-1.5", "omni-moderation-latest", "text-embedding-ada-002", "gpt-transcribe",
  ])("%s 는 통과한다", (id) => {
    expect(hits(`model = "${id}"`)).toEqual([]);
  });

  it("대체 ID 는 공식 문서의 최신 세대를 가리킨다 (cycle 2009 — 손 목록이 한 세대 뒤처져 있었다)", () => {
    expect(hits('model = "claude-3-opus-20240229"')[0].message).toContain("claude-opus-5-6");
    expect(hits('model = "claude-sonnet-4-5-20250929"')[0].message).toContain("claude-sonnet-5-6");
    expect(hits('model = "text-embedding-004"')[0].message).toContain("gemini-embedding-001");
    expect(CURRENT_MODEL_IDS).toMatch(/claude-opus-5-6.*claude-sonnet-5-6/);
  });

  it("종료 예정 모델은 includeRetiring 일 때만 잡는다", () => {
    expect(hits('model = "gpt-4o-mini"', { includeRetiring: true })[0].message).toContain("2027-01-14");
    expect(hits('model = "gpt-4.1-mini"', { includeRetiring: true })).toHaveLength(1);
    expect(hits('model = "gpt-6-luna"', { includeRetiring: true })).toEqual([]);
  });

  it.each([
    ["tts-1-hd", "2027-01-06"], ["gpt-4o-mini-tts", "2027-01-06"], ["gpt-realtime", "2027-01-20"], ["gpt-audio-mini-2025-12-15", "2027-01-20"],
    ["gpt-image-2", "2027-02-10"], ["whisper-1", "2027-02-26"], ["gpt-4o-transcribe-diarize", "2027-02-26"],
    ["gpt-5.1", "2027-04-01"], ["gpt-5.3-codex", "2027-04-01"], ["gpt-5.4-nano", "2027-04-01"],
  ])("OpenAI 종료 예정 %s 는 includeRetiring 일 때만 잡는다 (cycle 2010)", (id, date) => {
    expect(hits(`model = "${id}"`)).toEqual([]);
    const r = hits(`model = "${id}"`, { includeRetiring: true });
    expect(r).toHaveLength(1);
    expect(r[0].message).toContain(date);
  });

  it("대안이 여럿인 규칙도 앞뒤 경계를 지킨다 (cycle 2010 — body 를 묶지 않으면 첫·끝 대안에만 경계가 붙는다)", () => {
    expect(hits('model = "my-dall-e-3"')).toEqual([]);
    expect(hits('model = "chatgpt-image-latest-x"')).toEqual([]);
    expect(hits('model = "xwhisper-1"', { includeRetiring: true })).toEqual([]);
    expect(hits('model = "tts-1-hdx"', { includeRetiring: true })).toEqual([]);
  });

  it.each([
    "from langchain.text_splitter import RecursiveCharacterTextSplitter",
    "from langchain.agents import AgentExecutor, create_react_agent",
    "from langchain import hub",
    "r = openai.ChatCompletion.create(model=m)",
    "llm = OpenAI(temperature=0)",
    "llm = ChatOpenAI(temperature=0)",
    "import google.generativeai as genai",
    "from google.generativeai import caching",
    "# pip install google-generativeai",
    'import { GoogleGenerativeAI } from "@google/generative-ai";',
  ])("사라진 SDK 호출을 잡는다: %s", (code) => {
    expect(hits(code)).toHaveLength(1);
  });

  it.each([
    "from langchain_text_splitters import RecursiveCharacterTextSplitter",
    "from langchain.agents import create_agent",
    "client = OpenAI()",
    "client = OpenAI(api_key=key, base_url=url)",
    'llm = ChatOpenAI(model="gpt-6-luna", temperature=0)',
    "llm = ChatOpenAI(",
    "o1 = 1",
  ])("현행 SDK 호출은 통과한다: %s", (code) => {
    expect(hits(code)).toEqual([]);
  });

  it("google-genai 에서 v1beta 없이 -latest 별칭이나 캐시를 쓰면 잡는다", () => {
    const call = (opts, rest) => `from google import genai\nc = genai.Client(${opts})\n${rest}`;
    const beta = 'http_options={"api_version": "v1beta"}';
    const alias = 'c.models.generate_content(model="gemini-flash-latest", contents=p)';
    const cache = 'c.caches.create(model="gemini-3.8-flash", config=cfg)';
    expect(hits(call("", alias))[0].message).toContain("v1beta");
    expect(hits(call("", cache))).toHaveLength(1);
    expect(hits(call(beta, `${alias}\n${cache}`))).toEqual([]);
    expect(hits(call("", 'c.models.generate_content(model="gemini-3.8-flash", contents=p)'))).toEqual([]);
    expect(hits('r = gateway.chat(model="gemini-pro-latest")')).toEqual([]);
  });

  it("본문 문장의 언급은 보지 않고, 줄 번호는 본문 기준이다", () => {
    expect(findRetiredModelUsage("`claude-3-opus` 는 종료됐다.\n")).toEqual([]);
    expect(hits('a = 1\nm = "gemini-pro"')[0].line).toBe(5);
  });

  it("Claude 응답의 content[0].text 를 잡고, 다른 API 는 건드리지 않는다", () => {
    expect(hits("import anthropic\nprint(r.content[0].text)")).toHaveLength(1);
    expect(hits(`d = {"model": "claude-opus-5-5"}\nprint(r["content"][0]["text"])`)).toHaveLength(1);
    expect(hits("print(result.content[0].text)")).toEqual([]);
  });
});

it("활성 엔트리의 코드 예제가 종료됐거나 종료 예고된 모델·사라진 SDK 를 부르지 않는다", () => {
  const dir = path.join(process.cwd(), "content");
  const errors = [];
  for (const file of findMdxFiles(dir)) {
    const rel = path.relative(dir, file);
    const raw = fs.readFileSync(file, "utf8");
    const { data, content } = matter(raw);
    if (data.status === "archived" || rel.startsWith("journal/")) continue; // journal 은 append-only 기록
    const offset = raw.slice(0, raw.length - content.length).split("\n").length - 1;
    for (const e of findRetiredModelUsage(content, { includeRetiring: true })) errors.push(`${rel}:${offset + e.line} ${e.message}`);
  }
  expect(errors).toEqual([]);
});
