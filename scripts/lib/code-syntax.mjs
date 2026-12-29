/**
 * 코드 블록 문법 검사 — 각 언어의 실제 파서로 파싱만 한다 (예제는 실행 X).
 *
 * MDX 컴파일러는 펜스 안을 보지 않아, 닫는 괄호가 빠지거나 따옴표가 겹친 예제가 "정상" 으로 통과했다 (cycle 1750).
 *
 * - python → `python3` 의 ast.parse, json → JSON.parse, js/ts → typescript
 * - python 은 추가로 import 누락(표준 라이브러리·np·pd)과 null/true/false 를 잡는다 (cycle 1753). 그 밖의 정의 안 된 이름은
 *   일부러 줄인 조각이 많아 보지 않는다.
 * - python f-string 의 `{e}` 가 `(e)` 로 바뀐 것을 잡는다 (cycle 1760). 생성 모델이 본문용 "중괄호는 괄호로" 규칙을 코드에도 적용해
 *   문법은 맞는데 값 대신 글자 그대로 나온다 (`"Bearer (api_key)"` 는 인증 실패).
 * - 의사코드는 ```text, 주석 있는 JSON 은 ```jsonc, 한 줄에 하나인 JSON 은 ```jsonl 로 표기하면 대상에서 빠진다.
 * - python async 함수 안에서 await 없이 부른 차단 호출(time.sleep·requests·동기 LLM SDK)을 잡는다 (cycle 1800). 병렬로 보이지만 직렬로 돈다.
 * - js/ts 는 `{ ... }` 같은 생략 표기가 든 블록을 건너뛴다 (일부러 줄인 조각).
 * - bash 는 `<자리표시자>` 가 리다이렉션으로 읽혀 오탐이 대부분이라 보지 않는다.
 */
import { spawnSync } from "node:child_process";
import { extractFencedBlocks } from "./md-fences.mjs";

const JS_LANGS = new Set(["js", "javascript", "mjs", "jsx", "ts", "typescript", "tsx"]);
const JSX_LANGS = new Set(["js", "javascript", "mjs", "jsx"]);
const ELLIPSIS = /\.\.\.(?![\w$([{'"`])/;

/**
 * 펜스 블록 추출 — md-fences 공용 규칙 (``` 와 ~~~, 닫는 펜스는 같은 문자·여는 길이 이상).
 * line 은 여는 펜스의 1-based 행. 이전 자체 구현은 ``` 만 봐서 ~~~python 은 검사 밖,
 * ~~~ 안의 ```python 예시는 검사 대상이었다 (cycle 1932).
 */
export function extractCodeBlocks(body) {
  return extractFencedBlocks(body).map((b) => {
    const lang = b.lang.match(/^[\w+#-]*/)[0].toLowerCase();
    return { lang: LANG_ALIASES[lang] ?? lang, line: b.line, code: b.code };
  });
}

/**
 * 같은 언어의 다른 표기 → 검사가 아는 이름 (cycle 1990). 화면(Shiki)은 cjs 를 JS, mts·cts 를 TS 로 그리는데
 * 검사는 이 표기를 몰라 깨진 예제가 통과했다. python3·py3 는 Shiki 가 평문으로 그리지만 Python 코드임이 분명하다.
 * 소비자(문법·예제 실행·패키지 검사)가 모두 이 함수를 거치므로 여기서 한 번에 바꾼다.
 * ipython·pycon(`>>>` 프롬프트)·json5 는 문법이 달라 바꾸지 않는다.
 * 셸·평문도 Shiki 4.0.2 의 이름으로 (cycle 1991): shellscript 는 bash, shellsession 은 console(`$ ` 프롬프트),
 * txt·plain·ansi 는 text. 모르던 때는 ```shellscript 의 지어낸 설치 패키지가 패키지 검사를, ```txt 출력 블록이 예제 실행 대조를 빠져나갔다.
 */
const LANG_ALIASES = {
  python3: "python", py3: "python", cjs: "js", mts: "ts", cts: "ts",
  shellscript: "bash", shellsession: "console", txt: "text", plain: "text", ansi: "text",
};

const PY_CHECK = `
import ast, importlib, json, re, symtable, sys, warnings
warnings.simplefilter("ignore")
STDLIB = set(sys.stdlib_module_names) - {"antigravity", "this"}  # import 하면 부작용이 있는 모듈 제외
JSON_LITERALS = {"null": "None", "true": "True", "false": "False"}

def has_attr(module, attr):
    try:
        return hasattr(importlib.import_module(module), attr)
    except Exception:
        return False

def bound_names(table):
    return {s.get_name() for s in table.get_symbols() if s.is_assigned() or s.is_imported() or s.is_namespace()}

def unbound_names(table, module_bound):
    out = set()
    for s in table.get_symbols():
        free = s.is_global() if table.get_type() != "module" else True
        if free and s.is_referenced() and s.get_name() not in module_bound:
            out.add(s.get_name())
    for child in table.get_children():
        out |= unbound_names(child, module_bound)
    return out

def missing_names(code, tree, earlier):
    table = symtable.symtable(code, "block", "exec")
    bound = bound_names(table) | earlier
    unbound = unbound_names(table, bound)
    earlier |= bound
    if any(isinstance(n, ast.ImportFrom) and n.names[0].name == "*" for n in ast.walk(tree)):
        return None
    for n in ast.walk(tree):
        if isinstance(n, ast.Name) and n.id in unbound and n.id in JSON_LITERALS:
            return [n.lineno, f"{n.id} 은 Python 이름이 아님 — {JSON_LITERALS[n.id]}"]
        if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id in unbound:
            name = n.value.id
            if name in ("np", "pd") or (name in STDLIB and has_attr(name, n.attr)):
                return [n.lineno, f"{name}.{n.attr} 를 쓰는데 {name} import 가 없음"]
    return None

# 끝의 !r · :.2f 는 형식 지정 — 이 표기가 붙으면 라벨일 수 없다 (cycle 1913: "(self.usage:.2f)" 를 못 잡아 값 대신 글자로 나간 글)
PAREN_EXPR = re.compile(r"(?<!\\w)\\(([A-Za-z_]\\w*)(?:\\.\\w+|\\[[^\\]]*\\])*(?:\\s*[-+*/]\\s*\\w+)?(?:![rsa])?(?::[<>=^+\\-#0-9,_.]*[a-zA-Z%]?)?\\)")

def lost_placeholders(tree):
    names = set()
    for n in ast.walk(tree):
        if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store):
            names.add(n.id)
        elif isinstance(n, ast.arg):
            names.add(n.arg)
        elif isinstance(n, ast.ExceptHandler) and n.name:
            names.add(n.name)
    for n in ast.walk(tree):
        if not isinstance(n, ast.JoinedStr):
            continue
        # 같은 문자열이 값을 중괄호로도 쓰면 (name) 은 라벨 — f"정확도 (accuracy): {accuracy}"
        shown = {x.id for p in n.values if isinstance(p, ast.FormattedValue) for x in ast.walk(p.value) if isinstance(x, ast.Name)}
        for part in n.values:
            if not (isinstance(part, ast.Constant) and isinstance(part.value, str)):
                continue
            for m in PAREN_EXPR.finditer(part.value):
                label = m.group(0) == f"({m.group(1)})" and m.group(1) in shown
                if m.group(1) in names and not label:
                    yield part, m.group(0)

def lost_placeholder(tree):
    for part, text in lost_placeholders(tree):
        return [part.lineno, f"f-string 안의 {text} 는 값이 아니라 글자로 나옴 — 중괄호로"]
    return None

# async 함수 안에서 await 없이 부른 차단 호출 (cycle 1800). 호출이 끝날 때까지 이벤트 루프가 멈춰 gather 로 묶어도 직렬로 돈다.
# 이름으로 확실히 아는 것만 본다: time.sleep, requests, subprocess, urlopen, 동기 LLM SDK 호출 (.aio 클라이언트와 await 한 호출은 제외)
BLOCKING_CALLS = {"time.sleep", "requests.get", "requests.post", "requests.put", "requests.delete", "requests.request",
                  "subprocess.run", "subprocess.check_output", "urllib.request.urlopen", "urlopen"}
SYNC_SDK_TAILS = (".generate_content", ".completions.create", ".messages.create", ".embeddings.create", ".embed_content")

def dotted(node):
    parts = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    if isinstance(node, ast.Name):
        parts.append(node.id)
    return ".".join(reversed(parts))

def blocking_in_async(tree):
    awaited = {id(n.value) for n in ast.walk(tree) if isinstance(n, ast.Await)}
    for fn in ast.walk(tree):
        if not isinstance(fn, ast.AsyncFunctionDef):
            continue
        stack = list(fn.body)
        while stack:
            node = stack.pop()
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)):
                continue
            if isinstance(node, ast.Call) and id(node) not in awaited:
                name = dotted(node.func)
                if name in BLOCKING_CALLS or (name.endswith(SYNC_SDK_TAILS) and ".aio." not in name):
                    return [node.lineno, f"async 함수 {fn.name} 안의 {name}() 는 이벤트 루프를 멈춤 — 비동기 클라이언트를 await 하거나 asyncio.to_thread 로"]
            stack.extend(ast.iter_child_nodes(node))
    return None

def restore_placeholders(code):
    # f-string 의 글자 부분만 바꾼다. {n * (i + 1)} 처럼 식 안의 같은 표기를 바꾸면 문법은 맞고 뜻이 달라진다.
    # 글자 부분의 위치는 Python 3.12 부터 정확하다 (CI 와 로컬 모두 3.12 이상). 고친 결과가 파싱 안 되면 원본 유지
    fixed, count = code, 0
    while True:
        try:
            tree = ast.parse(fixed)
        except (SyntaxError, ValueError):
            return [code, 0]
        hit = next(lost_placeholders(tree), None)
        if hit is None:
            return [fixed, count]
        part, text = hit
        raw = fixed.encode()  # ast 의 col_offset 은 UTF-8 바이트 기준
        starts = [0]
        for line in raw.split(b"\\n"):
            starts.append(starts[-1] + len(line) + 1)
        a, b = starts[part.lineno - 1] + part.col_offset, starts[part.end_lineno - 1] + part.end_col_offset
        literal = raw[a:b].decode()
        segment = re.sub(r"(?:(?<!\\w)|(?<=\\\\[nrt]))" + re.escape(text), lambda _: "{" + text[1:-1] + "}", literal)
        if segment == literal:
            return [code, 0]
        fixed, count = raw[:a].decode() + segment + raw[b:].decode(), count + 1

if sys.argv[1:] == ["--fix"]:
    json.dump([restore_placeholders(code) for _, code in json.load(sys.stdin)], sys.stdout)
    sys.exit()

out = []
scopes = {}
for doc, code in json.load(sys.stdin):
    try:
        tree = ast.parse(code)
        out.append(missing_names(code, tree, scopes.setdefault(doc, set())) or lost_placeholder(tree) or blocking_in_async(tree))
    except SyntaxError as e:
        out.append([e.lineno or 1, e.msg])
    except ValueError as e:
        out.append([1, str(e)])
json.dump(out, sys.stdout)
`;

/** @param {Array<[number, string]>} codes - [글 번호, 코드]. 같은 글의 앞 블록에서 정의한 이름은 이어 쓸 수 있다 */
function checkPython(codes, args = []) {
  const r = spawnSync("python3", ["-I", "-c", PY_CHECK, ...args], {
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
    const errs = checkPython(python.map((p) => [p.i, p.block.code]));
    python.forEach((p, k) => add(p.i, p.block, errs[k]));
  }
  return results;
}

/**
 * python 예제의 f-string 에서 `(name)` 으로 바뀐 값을 `{name}` 으로 되돌린다 (cycle 1765).
 * 생성 모델은 오류를 알려 줘도 같은 실수를 반복해, 재시도 3회를 모두 쓰고 글이 버려질 수 있다.
 * @param {string} body
 * @returns {{fixed: string, count: number}} count = 고친 자리 수 (값 사이의 글자 부분 하나에서 같은 표기는 한 번으로 센다)
 */
export function restoreFStringPlaceholders(body) {
  const blocks = extractCodeBlocks(body).filter((b) => b.lang === "python" || b.lang === "py");
  if (blocks.length === 0) return { fixed: body, count: 0 };
  const results = checkPython(blocks.map((b) => [0, b.code]), ["--fix"]);
  const lines = body.split("\n");
  let count = 0;
  blocks.forEach((b, k) => {
    if (!results[k]?.[1]) return;
    count += results[k][1];
    const before = b.code.split("\n");
    // 줄 수는 그대로다. 바뀐 줄만 교체하고 펜스 들여쓰기는 원래 줄에서 가져온다
    results[k][0].split("\n").forEach((line, i) => {
      const at = b.line + i;
      if (line === before[i]) return;
      // CRLF 파일 (cycle 1994): 코드 줄엔 \r 이 없으므로 떼고 잘라 다시 붙인다
      const cr = lines[at].endsWith("\r") ? "\r" : "";
      const raw = cr ? lines[at].slice(0, -1) : lines[at];
      lines[at] = raw.slice(0, raw.length - before[i].length) + line + cr;
    });
  });
  return { fixed: lines.join("\n"), count };
}
