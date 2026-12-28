/**
 * 예제 실행 대조 (cycle 1810) — 문법은 맞지만 실행하면 주제의 동작이 안 일어나는 예제를
 * (1804 항상 참인 분기, 1808 한 워커로 몰리는 분배, 1809 충돌이 안 생기는 충돌 해결) 생성 단계에서 거부한다.
 */
import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { findExamplePairs, findOutputMismatches, findUncheckedLanguageOutputs, findUnverifiableOutputs, normalizeOutput } from "../lib/example-run.mjs";

const doc = (code, out, between = "") =>
  `본문\n\n\`\`\`python\n${code}\n\`\`\`\n${between}\n\`\`\`text\n${out}\n\`\`\`\n`;

const ROUND_ROBIN = `workers = {"a": 0, "b": 0}
for t in ["t1", "t2"]:
    w = min(workers, key=workers.get)
    BUMP
    print(t, w)`;

describe("findExamplePairs 출력 블록 표기 (cycle 1991)", () => {
  it("Shiki 가 평문으로 그리는 txt·plain·ansi 와 shellsession 출력 블록도 짝으로 본다", () => {
    for (const lang of ["txt", "plain", "ansi", "shellsession", "text"]) {
      expect(findExamplePairs("```python\nprint(1)\n```\n\n```" + lang + "\n2\n```\n")).toHaveLength(1);
    }
  });
});

describe("findOutputMismatches", () => {
  it("코드가 출력 블록대로 동작하면 통과, 동작이 사라지면 첫 차이 줄을 보고한다", () => {
    const ok = doc(ROUND_ROBIN.replace("BUMP", "workers[w] += 1"), "t1 a\nt2 b");
    expect(findOutputMismatches(ok)).toMatchObject({ mismatches: [], checked: 1 });

    const broken = doc(ROUND_ROBIN.replace("BUMP", "pass"), "t1 a\nt2 b");
    const r = findOutputMismatches(broken);
    expect(r.mismatches).toHaveLength(1);
    expect(r.mismatches[0]).toMatchObject({ line: 3 });
    expect(r.mismatches[0].message).toContain('2번째 줄: 출력 블록 "t2 b" / 실제 "t2 a"');
  });

  it("실행 오류와 출력 줄 수 차이도 보고한다", () => {
    expect(findOutputMismatches(doc("print(1/0)", "1")).mismatches[0].message).toContain("ZeroDivisionError");
    expect(findOutputMismatches(doc('print("a")\nprint("b")', "a")).mismatches[0].message).toContain('"(없음)"');
  });

  // cycle 1853: logging 은 기본으로 stderr 에 쓴다. 터미널에는 print 와 섞여 보이므로 모델은 출력 블록에
  // INFO: 줄을 넣는데, stdout 만 비교해 12-19 scout 글이 3회 거부로 버려졌다 ("출력 블록 INFO:... / 실제 {").
  it("stderr 로 나간 logging 줄까지 적은 출력 블록도, stdout 만 적은 출력 블록도 통과한다", () => {
    const code = 'import logging\nlogging.basicConfig(level=logging.INFO)\nlog = logging.getLogger("Engine")\nlog.info("start")\nprint("result 1")\nlog.info("done")';
    expect(findOutputMismatches(doc(code, "INFO:Engine:start\nresult 1\nINFO:Engine:done"))).toMatchObject({ mismatches: [], checked: 1 });
    expect(findOutputMismatches(doc(code, "result 1"))).toMatchObject({ mismatches: [], checked: 1 });
    // 순서가 틀리거나 없는 줄을 적으면 여전히 잡는다
    expect(findOutputMismatches(doc(code, "result 1\nINFO:Engine:start\nINFO:Engine:done")).mismatches).toHaveLength(1);
    expect(findOutputMismatches(doc(code, "INFO:Engine:start\nresult 2")).mismatches).toHaveLength(1);
    // 예외 traceback 은 출력으로 치지 않고 실행 오류로 보고한다
    expect(findOutputMismatches(doc('print("a")\nraise ValueError("x")', "a")).mismatches[0].message).toContain("ValueError");
  });

  it("줄 끝 공백·빈 줄 차이는 무시한다", () => {
    expect(normalizeOutput("a  \n\nb\n")).toBe("a\nb");
    expect(findOutputMismatches(doc('print("a")\nprint()\nprint("b")', "a\nb")).mismatches).toEqual([]);
  });

  it("파일·프로세스·네트워크 모듈이나 탈출 통로를 쓰는 블록은 실행하지 않는다", () => {
    for (const code of [
      'import os\nprint(os.getcwd())',
      'import subprocess\nprint(1)',
      'from pathlib import Path\nprint(1)',
      'print(open("x").read())',
      'print(().__class__.__bases__[0].__subclasses__())',
      'import requests\nprint(1)',
    ]) {
      const r = findOutputMismatches(doc(code, "1"));
      expect(r.checked, code).toBe(0);
      expect(r.skipped, code).toHaveLength(1);
    }
    // __name__ 같은 읽기는 흔하고 무해하다
    expect(findOutputMismatches(doc('if __name__ == "__main__":\n    print(1)', "1")).checked).toBe(1);
  });

  // cycle 1816: 허용 모듈 안의 통로(random._os, asyncio 하위 프로세스, logging 파일 핸들러)로 AST 검사를 통과해
  // 셸 명령이 실제로 실행됐다. 생성 글은 외부 기사에서 오므로 런타임에서도 막는다.
  it("허용 모듈을 거쳐 밖으로 나가는 블록은 실행 중 막고 건너뜀으로 센다", () => {
    const marker = fs.mkdtempSync(`${process.env.TMPDIR ?? "/tmp"}/example-run-probe-`);
    try {
      const cases = {
        [`import random\nrandom._os.system("touch ${marker}/a")\nprint(1)`]: "os.system",
        [`import logging\nlogging.os.system("touch ${marker}/b")\nprint(1)`]: "os.system",
        [`import asyncio\nasync def m():\n    p = await asyncio.create_subprocess_shell("touch ${marker}/c")\n    await p.wait()\nasyncio.run(m())\nprint(1)`]: "subprocess.Popen",
        [`import logging\nlogging.basicConfig(filename="${marker}/d")\nlogging.warning("x")\nprint(1)`]: "open 쓰기",
        ['import random\nprint(random._os.read(random._os.open("/etc/hosts", 0), 10))']: "open ",
      };
      for (const [code, event] of Object.entries(cases)) {
        const r = findOutputMismatches(doc(code, "1"));
        expect(r.checked, code).toBe(0);
        expect(r.mismatches, code).toEqual([]);
        expect(r.skipped[0].reason, code).toContain(`example-run 차단: ${event}`);
      }
      expect(fs.readdirSync(marker)).toEqual([]);
    } finally {
      fs.rmSync(marker, { recursive: true, force: true });
    }
  });

  it("문자열로 속성을 꺼내는 함수, __self__, 허용 목록에 없는 하위 모듈은 실행 전에 건너뛴다", () => {
    for (const [code, reason] of [
      ['import operator, random\nprint(operator.attrgetter("_os")(random))', "attrgetter"],
      ['from operator import methodcaller\nprint(1)', "methodcaller"],
      ["print(print.__self__)", "__self__"],
      ["import logging.handlers\nprint(1)", "import logging.handlers"],
      ["from urllib import request\nprint(1)", "import urllib"],
    ]) {
      expect(findOutputMismatches(doc(code, "1")).skipped, code).toEqual([{ line: 3, reason }]);
    }
  });

  it("런타임 차단은 표준 라이브러리 정상 사용을 막지 않는다 (urllib.parse, dataclass, asyncio, 스레드 풀)", () => {
    const code = `from urllib.parse import urlparse
from dataclasses import dataclass
from concurrent.futures import ThreadPoolExecutor
import asyncio, re, uuid
@dataclass
class A:
    x: int
async def m():
    await asyncio.sleep(0)
    return 2
with ThreadPoolExecutor(2) as ex:
    s = sum(ex.map(lambda v: v * 2, [1, 2]))
print(urlparse("https://a.b/c").netloc, A(1).x, asyncio.run(m()), s, bool(re.compile("a").match("a")), len(str(uuid.uuid4())))`;
    expect(findOutputMismatches(doc(code, "a.b 1 2 6 True 36"))).toMatchObject({ mismatches: [], checked: 1, skipped: [] });
  });

  it("실행마다 출력이 다르면 대조하지 않는다", () => {
    const r = findOutputMismatches(doc("import random\nprint(random.random())", "0.5"));
    expect(r).toMatchObject({ checked: 0, mismatches: [], skipped: [{ reason: "실행마다 출력이 다름" }] });
  });

  it("출력 블록 없이 무언가를 출력하는 실행 가능 블록만 unpaired 로 돌려준다", () => {
    const body = [
      "```python\nprint('hi')\n```",
      "```python\nclass A:\n    pass\n```", // 출력 없음
      "```python\nimport httpx\nprint(1)\n```", // 실행 대상 아님
      "```python\nprint(undefined_from_earlier_block)\n```", // 앞 블록에 기대는 조각
    ].join("\n\n");
    expect(findOutputMismatches(body).unpaired).toEqual([1]);
  });
});

describe("findExamplePairs", () => {
  it("설명 2줄까지는 쌍으로 보고, 헤딩이나 긴 설명이 끼면 쌍이 아니다", () => {
    expect(findExamplePairs(doc("print(1)", "1", "출력:"))).toHaveLength(1);
    expect(findExamplePairs(doc("print(1)", "1", "## 다음 절"))).toHaveLength(0);
    expect(findExamplePairs(doc("print(1)", "1", "가\n\n나\n\n다"))).toHaveLength(0);
  });

  it("실제 글: 1808 에서 검증한 분배 예제는 통과하고, 부하 증가를 지우면 잡힌다", () => {
    const body = fs.readFileSync("content/agents/multi-agent-task-orchestration-delegation-patterns.mdx", "utf8");
    expect(findOutputMismatches(body)).toMatchObject({ mismatches: [], checked: 1 });
    const broken = body.replace("        worker.active += 1           #", "        pass  #");
    expect(broken).not.toBe(body);
    expect(findOutputMismatches(broken).mismatches).toHaveLength(1);
  });
});

describe("findUnverifiableOutputs (cycle 1915)", () => {
  const SPARK = 'from pyspark.sql import SparkSession\nspark = SparkSession.builder.getOrCreate()\nspark.range(1).show()';

  it("실행 대조를 못 하는 import 뒤에 붙은 출력 블록을 잡는다", () => {
    const run = findOutputMismatches(doc(SPARK, "+---+\n| id|\n+---+\n|  0|\n+---+"));
    expect(findUnverifiableOutputs(run)).toEqual([{ line: 3, module: "pyspark.sql" }]);
    const os = findOutputMismatches(doc("import os\nprint(os.sep)", "/"));
    expect(findUnverifiableOutputs(os)).toEqual([{ line: 3, module: "os" }]);
  });

  it("출력 블록 없는 외부 패키지 예제, 실행 대조된 예제, 출력이 흔들려 건너뛴 예제는 잡지 않는다", () => {
    expect(findUnverifiableOutputs(findOutputMismatches(`본문\n\n\`\`\`python\n${SPARK}\n\`\`\`\n`))).toEqual([]);
    expect(findUnverifiableOutputs(findOutputMismatches(doc("print(1)", "1")))).toEqual([]);
    const flaky = findOutputMismatches(doc("import random\nprint(random.random())", "0.5"));
    expect(flaky.skipped).toEqual([{ line: 3, reason: "실행마다 출력이 다름" }]);
    expect(findUnverifiableOutputs(flaky)).toEqual([]);
  });

  it("unicodedata 는 실행 대조 대상이다", () => {
    const r = findOutputMismatches(doc('import unicodedata\nprint(unicodedata.normalize("NFC", "e\\u0301") == "\\u00e9")', "True"));
    expect(r).toMatchObject({ checked: 1, mismatches: [], skipped: [] });
  });
});

describe("findUncheckedLanguageOutputs (cycle 1916)", () => {
  const pair = (lang, code, out, between = "") => `본문\n\n\`\`\`${lang}\n${code}\n\`\`\`\n${between}\n\`\`\`text\n${out}\n\`\`\`\n`;

  it("python 외 언어 예제가 출력하고 바로 뒤에 출력 블록이 붙으면 잡는다", () => {
    expect(findUncheckedLanguageOutputs(pair("javascript", "console.log(1)", "1"))).toEqual([{ line: 3, lang: "javascript" }]);
    expect(findUncheckedLanguageOutputs(pair("ts", "process.stdout.write('a')", "a", "출력:"))).toEqual([{ line: 3, lang: "ts" }]);
    expect(findUncheckedLanguageOutputs(pair("kotlin", 'println("x")', "x"))).toEqual([{ line: 3, lang: "kotlin" }]);
    expect(findUncheckedLanguageOutputs(pair("go", 'fmt.Println("x")', "x"))).toEqual([{ line: 3, lang: "go" }]);
  });

  it("출력하지 않는 코드 뒤 체크리스트, python·bash, 헤딩으로 떨어진 블록은 잡지 않는다", () => {
    expect(findUncheckedLanguageOutputs(pair("typescript", "const a = 1;", "□ 경계값 테스트 추가"))).toEqual([]);
    expect(findUncheckedLanguageOutputs(pair("python", "print(1)", "1"))).toEqual([]);
    expect(findUncheckedLanguageOutputs(pair("bash", "echo hi", "hi"))).toEqual([]);
    expect(findUncheckedLanguageOutputs(pair("javascript", "console.log(1)", "1", "## 다음 절"))).toEqual([]);
  });

  it("실제 글: 손으로 쓴 TS 예제 뒤 체크리스트는 통과하고, 생성 글의 지어낸 진단 출력 형태는 잡힌다", () => {
    const hand = fs.readFileSync("content/evaluation/ml-pipeline-normalization-range-assumption.mdx", "utf8");
    expect(findUncheckedLanguageOutputs(hand)).toEqual([]);
    const jsx = "import React from 'react';\nconst A = () => { console.log('x'); return null; };";
    expect(findUncheckedLanguageOutputs(pair("jsx", jsx, "React Doctor Report:\nOverall Score: 60/100", "진단 출력은 다음과 유사할 수 있습니다:"))).toEqual([{ line: 3, lang: "jsx" }]);
  });
});
