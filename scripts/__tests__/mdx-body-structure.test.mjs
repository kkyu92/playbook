/**
 * 회귀 테스트: LLM 생성 본문 구조 결함 탐지/정규화 (cycle 1632).
 *   - detectCollapsedBody: 개행 전부 소실 (2026-05~11 scout/gap-pull 12건)
 *   - normalizeNestedHeadings: `### ## 트레이드오프` / `**## X**` (19건)
 */
import { describe, it, expect } from "vitest";
import { detectCollapsedBody, detectTruncatedBody, normalizeNestedHeadings, detectJsxTraps } from "../lib/mdx-validate.mjs";

describe("detectCollapsedBody", () => {
  it("정상 본문은 null", () => {
    const body = "도입 문단.\n\n## 개념\n\n설명.\n\n```bash\necho '## not heading'\n```\n\n### 세부\n\n- [ ] 체크";
    expect(detectCollapsedBody(body)).toBeNull();
  });

  it("헤딩이 문장 뒤에 붙은 한 줄 본문 탐지", () => {
    const body = "에이전트는 중요합니다.## 자기 수정메커니즘 설명입니다.### 오류 감지재시도합니다.## 트레이드오프장단점.";
    expect(detectCollapsedBody(body)).toMatch(/줄바꿈 소실/);
  });

  it("인라인 코드 안 ## 은 무시", () => {
    const body = "설명 `a## b` 와 `c### d` 예시.\n\n## 섹션\n\n본문.";
    expect(detectCollapsedBody(body)).toBeNull();
  });

  it("중첩 헤딩 / 볼드 헤딩은 collapsed 로 오탐하지 않음", () => {
    const body = "문단.\n\n### ## 트레이드오프\n\n내용.\n\n**## 실전 체크리스트**\n\n- [ ] x";
    expect(detectCollapsedBody(body)).toBeNull();
  });
});

describe("normalizeNestedHeadings", () => {
  it("`### ## X` → `## X`, `**## X**` → `## X`", () => {
    const { fixed, count } = normalizeNestedHeadings("a\n### ## 트레이드오프\nb\n**## 실전 체크리스트**\nc");
    expect(count).toBe(2);
    expect(fixed).toBe("a\n## 트레이드오프\nb\n## 실전 체크리스트\nc");
  });

  it("코드 블록 안은 보존", () => {
    const body = "```md\n### ## keep\n```\n### ## fix";
    const { fixed, count } = normalizeNestedHeadings(body);
    expect(count).toBe(1);
    expect(fixed).toBe("```md\n### ## keep\n```\n## fix");
  });

  it("정상 헤딩은 변경 없음", () => {
    const body = "## A\n### B\n**굵게** 문장";
    expect(normalizeNestedHeadings(body)).toEqual({ fixed: body, count: 0 });
  });
});

describe("detectTruncatedBody (cycle 1669)", () => {
  it("펜스가 모두 닫힌 본문은 null", () => {
    expect(detectTruncatedBody("## a\n\n```js\nx\n```\n\n~~~\ny\n~~~\n")).toBeNull();
  });

  it("줄 중간에서 끊겨 펜스가 열린 채 끝나면 탐지 (실측: mermaid `A[` 절단)", () => {
    expect(detectTruncatedBody("## 흐름\n\n```mermaid\nflowchart TD\n    A[")).toMatch(/3행 코드 펜스/);
  });

  it("긴 펜스 안 짧은 펜스 중첩은 닫힘으로 보지 않음", () => {
    const body = "````python\ns = \"\"\"\n```markdown\n| a |\n```\n\"\"\"\n````\n";
    expect(detectTruncatedBody(body)).toBeNull();
  });

  it("info string 있는 줄은 닫는 펜스가 아님", () => {
    expect(detectTruncatedBody("```python\nx\n```markdown\ny\n")).toMatch(/본문 잘림/);
  });

  it("완결 본문 끝의 짝 없는 펜스도 탐지 (실측 4건)", () => {
    expect(detectTruncatedBody("## 체크리스트\n\n- [ ] a\n```")).toMatch(/4행/);
  });
});

describe("detectTruncatedBody — 펜스 밖 끊김 (cycle 1727, 실측 활성 4건)", () => {
  it("마지막 줄이 헤딩이면 빈 소절로 끝난 것", () => {
    expect(detectTruncatedBody("## 원리\n\n설명입니다.\n\n## 설계 원칙\n")).toMatch(/헤딩으로 끝남/);
  });

  it("쉼표·여는 괄호·등호로 끝나는 마지막 줄 탐지", () => {
    expect(detectTruncatedBody("## a\n\n이해도를 높여준다. 예를 들어,")).toMatch(/문장 중간/);
    expect(detectTruncatedBody("## a\n\n실제 환경에서는 `storage_type=")).toMatch(/문장 중간/);
    expect(detectTruncatedBody("## a\n\n모든 데이터는 데이터베이스(")).toMatch(/문장 중간/);
  });

  it("연결어미·조사로 끝나는 마지막 줄 탐지 (실측: `사용자가 이미지를 업로드하고`)", () => {
    expect(detectTruncatedBody("## a\n\n* **멀티모달**: 사용자가 이미지를 업로드하고")).toMatch(/문장 중간/);
    expect(detectTruncatedBody("## a\n\n이를 기반으로 UI를")).toMatch(/문장 중간/);
  });

  it("마침표 없는 목록·링크·표·URL·닫는 펜스로 끝나는 완결 본문은 null", () => {
    const ok = [
      "## a\n\n4. **압축 없는 장기 운영**: 메모리 효율 최저, 비용 최고",
      "## a\n\n- [x](/wiki/a/b): git log로 복구",
      "## a\n\n- [[a/b]] — 재분배 실행 런북",
      "## a\n\n| 항목 | 값 |\n|---|---|\n| a | b |",
      "## a\n\n- https://example.com/docs/",
      "## a\n\n- [ ] 실험 환경을 구축 완료",
      "## a\n\n- 측정한 결과",
      "## a\n\n```js\nconst a = [\n```\n",
    ];
    for (const body of ok) expect(detectTruncatedBody(body), body).toBeNull();
  });

  it("코드 블록 안의 `#` 주석 줄은 헤딩으로 보지 않음", () => {
    expect(detectTruncatedBody("## a\n\n```bash\n# 마지막 주석\n```")).toBeNull();
  });
});

describe("~~~ 와 4백틱 펜스 안은 본문 아님 (cycle 1931)", () => {
  const tilde = "## 예시\n\n~~~md\n### ## 트레이드오프\n본문 {name} 값\na## b c## d\n~~~\n\n끝.\n";

  it("normalizeNestedHeadings 가 ~~~ 안 코드를 고쳐 쓰지 않음", () => {
    expect(normalizeNestedHeadings(tilde)).toEqual({ fixed: tilde, count: 0 });
  });

  it("normalizeNestedHeadings 가 ````md 안 ``` 줄에서 코드 판정이 뒤집히지 않음", () => {
    const body = "````md\n```\n### ## 안쪽\n````\n\n### ## 바깥\n";
    const { fixed, count } = normalizeNestedHeadings(body);
    expect(count).toBe(1);
    expect(fixed).toBe("````md\n```\n### ## 안쪽\n````\n\n## 바깥\n");
  });

  it("detectJsxTraps 가 ~~~ 안 {중괄호} 를 경고하지 않고 밖은 경고", () => {
    expect(detectJsxTraps(tilde)).toEqual([]);
    const w = detectJsxTraps(tilde + "\n밖 {name}\n");
    expect(w).toHaveLength(1);
    expect(w[0].line).toBe(tilde.split("\n").length + 1);
  });

  it("detectCollapsedBody 가 ~~~ 안 헤딩 모양을 세지 않음", () => {
    expect(detectCollapsedBody(tilde)).toBeNull();
  });

  it("detectCollapsedBody 는 안 닫힌 펜스 뒤 본문도 계속 판정", () => {
    expect(detectCollapsedBody("```bash\n도입.## 개념 설명.## 다음")).not.toBeNull();
  });
});

describe("CRLF 본문 (cycle 1997)", () => {
  const crlf = (s) => s.replace(/\n/g, "\r\n");

  it("detectTruncatedBody 가 CRLF 에서도 안 닫힌 펜스를 잡음", () => {
    expect(detectTruncatedBody(crlf("## A\n\n본문.\n\n```bash\necho hi\n"))).toMatch(/5행 코드 펜스가 닫히지 않은/);
  });

  it("detectTruncatedBody 가 CRLF 에서 닫힌 펜스·4백틱 중첩을 정상으로 봄", () => {
    expect(detectTruncatedBody(crlf("## A\n\n```py\nx\n```\n\n끝.\n"))).toBeNull();
    expect(detectTruncatedBody(crlf("````md\n```\n안쪽\n```\n````\n\n끝.\n"))).toBeNull();
  });

  it("detectTruncatedBody 가 CRLF 에서 헤딩·문장 중간 끝을 잡음", () => {
    expect(detectTruncatedBody(crlf("## A\n\n본문.\n\n## 빈 소절\n"))).toMatch(/헤딩으로 끝남/);
    expect(detectTruncatedBody(crlf("## A\n\n이것은 설정을\n"))).toMatch(/문장 중간/);
  });

  it("normalizeNestedHeadings 가 CRLF 줄을 고치고 \\r 을 보존", () => {
    const { fixed, count } = normalizeNestedHeadings(crlf("### ## 트레이드오프\n내용\n**## 체크**\n"));
    expect(count).toBe(2);
    expect(fixed).toBe(crlf("## 트레이드오프\n내용\n## 체크\n"));
  });
});
