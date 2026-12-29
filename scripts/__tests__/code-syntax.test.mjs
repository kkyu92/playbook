/**
 * 코드 블록 문법 검사 (cycle 1750) — 활성 글 42건이 깨진 예제·잘못된 언어 표기로 통과하던 사각지대.
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, it, expect } from "vitest";
import { extractCodeBlocks, findCodeSyntaxErrors, restoreFStringPlaceholders } from "../lib/code-syntax.mjs";

const check = async (lang, code) => (await findCodeSyntaxErrors([`본문\n\n\`\`\`${lang}\n${code}\n\`\`\`\n`]))[0];

describe("findCodeSyntaxErrors", () => {
  it("언어별 오류를 본문 기준 줄 번호와 함께 돌려준다", async () => {
    expect(await check("python", "import os\nclass A(Base:\n    x: int")).toMatchObject([{ lang: "python", line: 5 }]);
    expect(await check("json", '{\n  "a": 1 // 주석\n}')).toHaveLength(1);
    expect(await check("typescript", "const n = < 5;")).toMatchObject([{ lang: "typescript", line: 4 }]);
  });

  it("정상 코드, 검사 대상이 아닌 언어, 생략 표기는 통과", async () => {
    expect(await check("python", 'x = f"{1}"')).toEqual([]);
    expect(await check("typescript", "const f = ({ a, ...rest }) => <p {...rest}>{a}</p>;")).toEqual([]);
    expect(await check("ts", "await db.insert({ ... });")).toEqual([]);
    expect(await check("jsonc", "{} // 주석")).toEqual([]);
    expect(await check("text", "A → B")).toEqual([]);
  });

  it("Python: import 누락과 JSON 리터럴을 잡는다", async () => {
    expect(await check("python", "x = 1\nm = re.search('a', 'b')")).toMatchObject([{ line: 5 }]);
    expect(await check("python", "def f():\n    return os.path.join('a')\ndef g():\n    import os")).toHaveLength(1);
    expect(await check("python", 'x = {"a": null}')).toHaveLength(1);
    expect(await check("python", "df = pd.DataFrame()")).toHaveLength(1);
  });

  it("Python: f-string 의 중괄호가 괄호로 바뀐 것을 잡는다", async () => {
    expect(await check("python", 'def f(api_key):\n    return f"Bearer (api_key)"')).toMatchObject([{ line: 5 }]);
    expect(await check("python", 'try:\n    g()\nexcept E as e:\n    print(f"코드 (e.returncode)")')).toHaveLength(1);
    expect(await check("python", 'for i in x:\n    print(f"{i}: (i + 1)")')).toHaveLength(1);
    // 같은 문자열에서 값을 중괄호로 따로 쓰면 괄호는 라벨이다
    expect(await check("python", 'accuracy = 0.9\nprint(f"정확도 (accuracy): {accuracy:.2f}")')).toEqual([]);
    expect(await check("python", 'a = b = 1\nprint(f"(a) / {b}")')).toHaveLength(1);
    // 값이 아닌 괄호: 정의되지 않은 낱말, 함수 표기, 중괄호로 쓴 값, f 가 없는 문자열
    expect(await check("python", 'def f(path):\n    return f"{path} (optional), read(path), ({path})" + "(path)"')).toEqual([]);
  });

  it("Python: async 함수 안에서 await 없이 부른 차단 호출을 잡는다 (병렬이 아니라 직렬로 돈다)", async () => {
    const sdk = "async def run(p):\n    r = client.models.generate_content(model='m', contents=p)\n    return r.text";
    expect(await check("python", sdk)).toMatchObject([{ line: 5 }]);
    expect(await check("python", "import time\nasync def f():\n    time.sleep(1)")).toHaveLength(1);
    expect(await check("python", "import requests\nasync def f(u):\n    return requests.get(u).json()")).toHaveLength(1);
    expect(await check("python", "async def f(c):\n    return c.chat.completions.create(model='m', messages=[])")).toHaveLength(1);
    // 비동기 클라이언트를 await, 스레드로 넘김, 동기 함수 안, async 안의 일반 def 는 통과
    expect(await check("python", "async def f(c, p):\n    r = await c.aio.models.generate_content(model='m', contents=p)\n    return r")).toEqual([]);
    expect(await check("python", "import asyncio, time\nasync def f():\n    await asyncio.to_thread(time.sleep, 1)")).toEqual([]);
    expect(await check("python", "import time\ndef f():\n    time.sleep(1)")).toEqual([]);
    expect(await check("python", "import time\nasync def f():\n    def g():\n        time.sleep(1)\n    return g")).toEqual([]);
    expect(await check("python", "async def f(c):\n    return await c.messages.create(model='m', messages=[])")).toEqual([]);
  });

  it("Python: 조각 코드와 앞 블록에서 이어지는 이름은 통과", async () => {
    expect(await check("python", "queue.append(task)\nrouter.run(request)")).toEqual([]);
    expect(await check("python", "def f(time):\n    return time.time()")).toEqual([]);
    const body = "```python\nimport json\n```\n\n```python\njson.dumps({})\n```";
    expect((await findCodeSyntaxErrors([body, "```python\njson.dumps({})\n```"])).map((r) => r.length)).toEqual([0, 1]);
  });

  it("본문 여러 개의 결과가 섞이지 않는다", async () => {
    const bad = "```python\nx = (\n```";
    const ok = "```python\nx = 1\n```";
    expect((await findCodeSyntaxErrors([ok, bad, ok])).map((r) => r.length)).toEqual([0, 1, 0]);
  });
});

describe("extractCodeBlocks", () => {
  it("~~~python 도 검사하고 ~~~ 안의 ```python 예시는 검사하지 않는다 (cycle 1932)", async () => {
    const body = "~~~md\n```python\ndef broken(:\n```\n~~~\n\n~~~python\nif x\n~~~\n";
    expect(extractCodeBlocks(body).map((b) => [b.lang, b.line])).toEqual([["md", 1], ["python", 7]]);
    const [errs] = await findCodeSyntaxErrors([body]);
    expect(errs.map((e) => e.line)).toEqual([8]);
  });

  it("백틱 4개 펜스 안의 3개 펜스는 내용으로 본다", () => {
    const blocks = extractCodeBlocks('````python\nx = """\n```js\n1\n```\n"""\n````\n\n```json\n{}\n```');
    expect(blocks.map((b) => [b.lang, b.line])).toEqual([["python", 1], ["json", 9]]);
  });

  it("같은 언어의 다른 표기(python3·py3·cjs·mts·cts)도 검사하고, 문법이 다른 표기는 건너뛴다 (cycle 1990)", async () => {
    const broken = { python3: "print((1)", py3: "print((1)", cjs: "const a = (1;", mts: "const a = (1;", cts: "const a = (1;" };
    for (const [tag, code] of Object.entries(broken)) {
      const [errs] = await findCodeSyntaxErrors(["```" + tag + "\n" + code + "\n```\n"]);
      expect(errs, tag).toHaveLength(1);
    }
    for (const tag of ["pycon", "ipython", "json5"]) {
      const [errs] = await findCodeSyntaxErrors(["```" + tag + "\n>>> print((1)\n{a: 1,}\n```\n"]);
      expect(errs, tag).toEqual([]);
    }
  });

  it("python3 표기의 f-string 자리표시자도 되돌린다", () => {
    const { fixed, count } = restoreFStringPlaceholders('```python3\nname = "a"\nprint(f"hi (name)")\n```\n');
    expect(count).toBe(1);
    expect(fixed).toContain('f"hi {name}"');
  });
});

describe("content/ 활성 글", () => {
  it("코드 예제가 모두 표기한 언어로 파싱된다", async () => {
    const root = path.join(process.cwd(), "content");
    const files = fs
      .readdirSync(root, { recursive: true })
      .filter((f) => f.endsWith(".mdx"))
      .map((f) => ({ f, raw: fs.readFileSync(path.join(root, f), "utf8") }))
      .filter(({ raw }) => matter(raw).data.status !== "archived");
    const results = await findCodeSyntaxErrors(files.map(({ raw }) => raw));
    const failures = results.flatMap((errs, i) => errs.map((e) => `${files[i].f}:${e.line} [${e.lang}] ${e.message}`));
    expect(failures).toEqual([]);
  }, 30_000);
});

describe("restoreFStringPlaceholders", () => {
  const md = (code, indent = "") => `본문 (goal)\n\n${indent}\`\`\`python\n${code.split("\n").map((l) => indent + l).join("\n")}\n${indent}\`\`\`\n`;

  it("f-string 안의 값만 중괄호로 되돌리고 본문과 다른 괄호는 그대로 둔다", async () => {
    const { fixed, count } = restoreFStringPlaceholders(
      md(`def f(goal, task):\n    x = (goal) + f"목표 (goal) / 작업 (task['id'])"\n    return f"""여러 줄\n(goal) 끝"""`),
    );
    expect(fixed).toBe(md(`def f(goal, task):\n    x = (goal) + f"목표 {goal} / 작업 {task['id']}"\n    return f"""여러 줄\n{goal} 끝"""`));
    expect(count).toBe(3);
    expect((await findCodeSyntaxErrors([fixed]))[0]).toEqual([]);
  });

  it("목록 안에 들여쓴 코드 블록도 들여쓰기를 유지한다", () => {
    expect(restoreFStringPlaceholders(md(`a = 1\nprint(f"값 (a)")`, "  ")).fixed).toBe(md(`a = 1\nprint(f"값 {a}")`, "  "));
  });

  it("같은 표기가 식 안이나 함수 표기에 있으면 그쪽은 건드리지 않는다", () => {
    const fix = (code) => restoreFStringPlaceholders(md(code)).fixed;
    expect(fix(`n = i = 1\nprint(f"한글 {n * (i + 1)}번째 (i + 1)")`)).toBe(md(`n = i = 1\nprint(f"한글 {n * (i + 1)}번째 {i + 1}")`));
    expect(fix(`d = [1]\nprint(f"{len(d[0])} (d[0])")`)).toBe(md(`d = [1]\nprint(f"{len(d[0])} {d[0]}")`));
    expect(fix(`name = 1\nprint(f"run(name) 에 (name)")`)).toBe(md(`name = 1\nprint(f"run(name) 에 {name}")`));
    expect(fix(`a = 1\nprint(f"줄바꿈\\n(a)")`)).toBe(md(`a = 1\nprint(f"줄바꿈\\n{a}")`));
    // 형식 지정자가 붙은 값 (cycle 1913 — 실제 글에 나간 형태)
    expect(fix(`class C:\n    def f(self):\n        return f"사용 (self.usage:.2f) GB, (self.name!r)"`)).toBe(
      md(`class C:\n    def f(self):\n        return f"사용 {self.usage:.2f} GB, {self.name!r}"`),
    );
    // 공백 섞인 설명은 형식 지정이 아니다
    expect(fix(`acc = 1\nprint(f"정확도 (acc: 90%) 기준")`)).toBe(md(`acc = 1\nprint(f"정확도 (acc: 90%) 기준")`));
  });

  it("고칠 것이 없거나 파싱이 안 되면 원본 그대로", () => {
    for (const code of [`a = 1\nprint(f"값 (a): {a}")`, `a = 1\nprint(f"(a)"`, `print("(a)")`]) {
      expect(restoreFStringPlaceholders(md(code))).toEqual({ fixed: md(code), count: 0 });
    }
  });
});

describe("CRLF 본문 (cycle 1994)", () => {
  it("restoreFStringPlaceholders 가 CRLF 를 지키며 되쓴다", () => {
    const md = (s) => `본문\n\n> \`\`\`python\n> name = "a"\n> print(f"hi ${s}")\n> \`\`\`\n`.replace(/\n/g, "\r\n");
    const { fixed, count } = restoreFStringPlaceholders(md("(name)"));
    expect(count).toBe(1);
    expect(fixed).toBe(md("{name}"));
  });
  it("문법 검사가 CRLF 본문에서 죽지 않는다", async () => {
    const [errs] = await findCodeSyntaxErrors(["```json\r\n{\"a\": 1}\r\n```\r\n"]);
    expect(errs).toEqual([]);
  });
});
