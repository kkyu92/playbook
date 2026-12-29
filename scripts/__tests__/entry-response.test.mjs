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

  describe("끝 표시만 빠뜨린 응답 (cycle 1944 — 실제 응답이 체크리스트까지 끝나고 표시만 없었다)", () => {
    const FINAL = { finalSection: { heading: "## 실전 체크리스트", minItems: 3 } };
    const items = ["- [ ] 토큰이 바닥나면 요청을 거절하는가?", "- [ ] 버킷 크기를 설정으로 바꿀 수 있다.", "- [ ] 거절 횟수를 기록함"];
    const done = `${BODY}\n\n## 실전 체크리스트\n\n${items.join("\n")}`;
    const noEnd = (body) => response(META, body).replace("\n===END===", "");

    it("마지막 소절이 최소 항목 수까지 끝났으면 받는다", () => {
      expect(parseEntryResponse(noEnd(done), FINAL).body).toBe(done);
      expect(parseEntryResponse(`${noEnd(done)}\n\n`, FINAL).body).toBe(done);
    });

    it("마지막 소절 기준을 안 주면 지금처럼 거부한다", () => {
      expect(() => parseEntryResponse(noEnd(done))).toThrow(/===END===/);
    });

    it("완성이 아니면 이유와 마지막 줄을 붙여 거부한다", () => {
      const cases = [
        [`${BODY}\n\n토큰 버킷 크기는 트래픽에 따라`, /문장 끝이 아님: "토큰 버킷 크기는 트래픽에 따라"/],
        [`${BODY}\n\n버킷을 비우고 다음`, /문장 끝이 아님/],
        [`${BODY}\n\n## 트레이드오프\n\n버스트를 허용한다.`, /마지막 소절이 ## 실전 체크리스트 가 아님/],
        [`${BODY}\n\n## 실전 체크리스트\n\n${items.slice(0, 2).join("\n")}`, /항목 2개 \(최소 3\)/],
        [`${done}\n\n이 항목을 배포 전에 확인한다.`, /목록 항목으로 끝나지 않음/],
        [`${BODY}\n\n## 실전 체크리스트`, /헤딩으로 끝남/],
        [`${done}\n\n\`\`\`python\nprint(1)`, /펜스가 닫히지 않은/],
        [`${done}\n- [ ] 모델 가중치를`, /문장 중간/],
        ["", /본문 없음/],
      ];
      for (const [body, err] of cases) expect(() => parseEntryResponse(noEnd(body), FINAL)).toThrow(err);
    });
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

// cycle 2011: 모델이 제목에 줄바꿈을 넣은 응답이 그대로 저장돼 보존 글 9편의 제목이 여러 줄이 됐다.
describe("parseEntryResponse — 제목·설명은 한 줄로 합친다 (cycle 2011)", () => {
  it("줄바꿈과 앞뒤 공백을 공백 하나로 바꾼다", () => {
    const meta = { ...META, title: "LLM Token Optimization \n\n  — Detecting X", description: "첫 줄\r\n둘째 줄" };
    const r = parseEntryResponse(response(meta));
    expect(r.title).toBe("LLM Token Optimization — Detecting X");
    expect(r.description).toBe("첫 줄 둘째 줄");
  });
});
