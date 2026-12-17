import { describe, it, expect } from "vitest";
import { parseEntryResponse, ENTRY_FORMAT_INSTRUCTIONS } from "../lib/entry-response.mjs";

const META = {
  title: "토큰 버킷 — 요청 제한",
  description: "한 줄",
  tags: ["rate-limit", "python", "llm"],
  slug: "token-bucket",
  connections: ["agents/a", "agents/b", "agents/c"],
};
const BODY = [
  "토큰 버킷은 요청을 제한한다.",
  "",
  "```mermaid",
  "graph TD",
  '    A["요청"] --> B["버킷"]',
  "```",
  "",
  "```python",
  'print(f"남은 토큰: {tokens}\\n")',
  'data = {"key": "C:\\\\tmp"}',
  "```",
].join("\n");
const response = (meta = META, body = BODY) => `${JSON.stringify(meta, null, 2)}\n===BODY===\n${body}\n===END===`;

describe("parseEntryResponse — 본문을 JSON 문자열 밖에서 받는다", () => {
  it("따옴표·역슬래시가 있는 코드를 글자 그대로 보존한다", () => {
    expect(parseEntryResponse(response())).toEqual({ ...META, body: BODY });
  });

  it("메타만 ```json 펜스로 감싼 응답도 읽는다 (앞 펜스는 클라이언트가 먼저 떼기도 함)", () => {
    const fenced = `\`\`\`json\n${JSON.stringify(META)}\n\`\`\`\n===BODY===\n${BODY}\n===END===`;
    expect(parseEntryResponse(fenced).body).toBe(BODY);
    expect(parseEntryResponse(fenced.replace("```json\n", "")).title).toBe(META.title);
  });

  it("끝 표시가 없으면 잘린 응답으로 거부한다", () => {
    expect(() => parseEntryResponse(response().replace("\n===END===", ""))).toThrow(/===END===/);
  });

  it("본문 구분선이 없으면 거부한다", () => {
    expect(() => parseEntryResponse(JSON.stringify({ ...META, body: BODY }))).toThrow(/===BODY===/);
  });

  it("문장 안에 나온 표시는 구분선으로 보지 않는다", () => {
    const body = `설명에 ===END=== 를 적어도 된다.\n${BODY}`;
    expect(parseEntryResponse(response(META, body)).body).toBe(body);
  });

  it("스키마 강제가 사라진 메타 필드를 직접 검사한다", () => {
    for (const bad of [{ title: "" }, { slug: 3 }, { description: null }, { tags: "a,b" }, { connections: [1] }]) {
      expect(() => parseEntryResponse(response({ ...META, ...bad }))).toThrow(Object.keys(bad)[0]);
    }
    expect(() => parseEntryResponse(`[]\n===BODY===\n${BODY}\n===END===`)).toThrow(/메타/);
  });

  it("프롬프트 안내의 예시 형식이 파서와 맞는다", () => {
    const example = ENTRY_FORMAT_INSTRUCTIONS.slice(ENTRY_FORMAT_INSTRUCTIONS.indexOf("{"));
    expect(parseEntryResponse(example).slug).toBeTruthy();
  });
});
