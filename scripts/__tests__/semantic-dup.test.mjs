/**
 * 회귀 테스트: semantic-dup 토큰화가 코드 블록을 빼는지 (cycle 1931).
 * 이전엔 ``` 정규식이라 ~~~ 펜스 코드가 유사도에 섞였고, 코드 안 "## 주석" 줄이 소제목(가중치 2)으로 셌다.
 */
import { describe, it, expect } from "vitest";
import { tokenize, termFrequencies } from "../lib/semantic-dup.mjs";

describe("tokenize — 코드 블록 제외", () => {
  it("``` 와 ~~~ 펜스 안 단어를 모두 버린다", () => {
    const text = "본문 harness\n\n```python\nbackticked = 1\n```\n\n~~~bash\ntildecode run\n~~~\n";
    const t = tokenize(text);
    expect(t).toContain("harness");
    expect(t).not.toContain("backticked");
    expect(t).not.toContain("tildecode");
  });
});

describe("termFrequencies — 소제목", () => {
  it("코드 블록 안 ## 주석 줄은 소제목 가중치를 받지 않는다", () => {
    const body = "## realheading\n\n~~~python\n## fakeheading\n~~~\n\n```bash\n## fakebash\n```\n";
    const tf = termFrequencies({ frontmatter: {}, body });
    expect(tf.get("realheading")).toBe(2 + 1); // 소제목 2 + 본문 1
    expect(tf.has("fakeheading")).toBe(false);
    expect(tf.has("fakebash")).toBe(false);
  });
});
