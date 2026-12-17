/**
 * 코드 블록 문법 검사 — 각 언어의 실제 파서로 파싱만 한다 (실행 X).
 *
 * MDX 컴파일러는 펜스 안을 보지 않아, 닫는 괄호가 빠지거나 따옴표가 겹친 예제가 "정상" 으로 통과했다 (cycle 1750).
 *
 * - python → `python3` 의 ast.parse, json → JSON.parse, js/ts → typescript
 * - 의사코드는 ```text, 주석 있는 JSON 은 ```jsonc, 한 줄에 하나인 JSON 은 ```jsonl 로 표기하면 대상에서 빠진다.
 * - js/ts 는 `{ ... }` 같은 생략 표기가 든 블록을 건너뛴다 (일부러 줄인 조각).
 * - bash 는 `<자리표시자>` 가 리다이렉션으로 읽혀 오탐이 대부분이라 보지 않는다.
 */
import { spawnSync } from "node:child_process";

const JS_LANGS = new Set(["js", "javascript", "mjs", "jsx", "ts", "typescript", "tsx"]);
const JSX_LANGS = new Set(["js", "javascript", "mjs", "jsx"]);
const ELLIPSIS = /\.\.\.(?![\w$([{'"`])/;

/** 펜스 블록 추출 — 닫는 펜스는 여는 펜스보다 짧지 않아야 한다 (CommonMark). line 은 여는 펜스의 1-based 행. */
export function extractCodeBlocks(body) {
  const lines = body.split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(/^(\s*)(`{3,})([\w+#-]*)/);
    if (!open) continue;
    const [, indent, fence, lang] = open;
    const code = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const close = lines[j].match(/^\s*(`{3,})\s*$/);
      if (close && close[1].length >= fence.length) break;
      code.push(lines[j].startsWith(indent) ? lines[j].slice(indent.length) : lines[j]);
    }
    blocks.push({ lang: lang.toLowerCase(), line: i + 1, code: code.join("\n") });
    i = j;
  }
  return blocks;
}

const PY_CHECK = `
import ast, json, sys, warnings
warnings.simplefilter("ignore")
out = []
for code in json.load(sys.stdin):
    try:
        ast.parse(code)
        out.append(None)
    except SyntaxError as e:
        out.append([e.lineno or 1, e.msg])
    except ValueError as e:
        out.append([1, str(e)])
json.dump(out, sys.stdout)
`;

function checkPython(codes) {
  const r = spawnSync("python3", ["-I", "-c", PY_CHECK], {
    input: JSON.stringify(codes),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error?.code === "ENOENT") {
    console.warn("⚠ python3 없음 — Python 코드 블록 문법 검사 건너뜀");
    return codes.map(() => null);
  }
  if (r.status !== 0) throw new Error(`Python 문법 검사 실행 실패: ${r.error?.message ?? r.stderr}`);
  return JSON.parse(r.stdout);
}

let tsPromise;
async function checkJs(code, lang) {
  tsPromise ??= import("typescript").then((m) => m.default);
  const ts = await tsPromise;
  // .ts 표기에 JSX 를 쓴 글이 많아 ts 도 tsx 로 읽는다 (문법 강조 외에는 차이 없음)
  const kind = JSX_LANGS.has(lang) ? ts.ScriptKind.JSX : ts.ScriptKind.TSX;
  const sf = ts.createSourceFile("block.tsx", code, ts.ScriptTarget.Latest, false, kind);
  const d = sf.parseDiagnostics[0];
  if (!d) return null;
  return [sf.getLineAndCharacterOfPosition(d.start).line + 1, ts.flattenDiagnosticMessageText(d.messageText, " ")];
}

/**
 * @param {string[]} bodies - 본문 목록 (파일 여러 개를 python 한 번으로 검사)
 * @returns {Promise<Array<Array<{lang: string, line: number, message: string}>>>} bodies 와 같은 순서. line 은 본문 기준 1-based
 */
export async function findCodeSyntaxErrors(bodies) {
  const results = bodies.map(() => []);
  const python = [];
  const add = (i, block, err) =>
    err && results[i].push({ lang: block.lang, line: block.line + err[0], message: err[1] });

  for (const [i, body] of bodies.entries()) {
    for (const block of extractCodeBlocks(body)) {
      if (block.lang === "python" || block.lang === "py") {
        python.push({ i, block });
      } else if (block.lang === "json") {
        try {
          JSON.parse(block.code);
        } catch (e) {
          add(i, block, [1, e.message]);
        }
      } else if (JS_LANGS.has(block.lang) && !ELLIPSIS.test(block.code)) {
        add(i, block, await checkJs(block.code, block.lang));
      }
    }
  }
  if (python.length > 0) {
    const errs = checkPython(python.map((p) => p.block.code));
    python.forEach((p, k) => add(p.i, p.block, errs[k]));
  }
  return results;
}
