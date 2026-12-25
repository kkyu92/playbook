/**
 * python 예제를 실제로 실행해 바로 뒤 출력 블록과 대조한다 (cycle 1810).
 *
 * 문법 검사(code-syntax.mjs)는 통과하지만 실행하면 주제의 동작이 일어나지 않는 예제가 gap-pull 글에서 반복됐다:
 * 분기 조건이 항상 참인 라우팅 (1804), 작업이 한 워커에만 몰리는 분배 (1808), 충돌이 한 번도 안 생기는 충돌 해결 (1809).
 * 생성 모델이 적은 "예상 출력" 과 실제 출력이 다르면 모델이 믿은 동작과 코드가 다르다는 뜻이다.
 *
 * 대상: ```python 블록 바로 뒤의 ```text 블록 (사이에 헤딩 없는 설명 2줄까지 허용).
 * 안전: 생성된 코드를 실행하므로 두 겹으로 막는다.
 *   1) 실행 전 AST 검사 — 허용 목록의 모듈만(하위 모듈은 이름 그대로 있어야 함) import 하고, open/exec/eval/__import__ 를 부르거나
 *      __globals__·__subclasses__·__self__ 같은 탈출용 속성, attrgetter 처럼 문자열로 속성을 꺼내는 함수를 쓰면 건너뛴다.
 *   2) 실행 중 audit hook — 허용 모듈 안에도 바깥으로 가는 길이 있다 (random._os.system, asyncio.create_subprocess_shell,
 *      logging.basicConfig(filename=...)). 프로세스 실행·네트워크·파일 쓰기와 python 설치 폴더·임시 폴더 밖 읽기를 런타임에 막는다.
 *      막히면 건너뜀으로 센다 (예제가 틀린 게 아니라 돌릴 수 없는 것).
 *   그 밖에 `python3 -I -B`, 빈 임시 폴더, PATH 만 있는 환경, 10초 제한.
 * 비결정: 두 번 실행해 출력이 다르면 (시간·난수) 대조하지 않는다.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractCodeBlocks } from "./code-syntax.mjs";

const OUTPUT_LANGS = new Set(["text", "", "plaintext", "output", "console"]);
const TIMEOUT_MS = 10_000;

// 실행해도 밖에 영향이 없는 모듈만. os·sys·subprocess·socket·shutil·pathlib·urllib·http 등은 일부러 뺐다.
// 하위 모듈은 전체 이름이 있어야 한다 — "logging" 이 있어도 logging.handlers(SocketHandler·SMTPHandler) 는 안 된다
const SAFE_MODULES = [
  "collections.abc", "concurrent.futures", "urllib.parse",
  "abc", "asyncio", "base64", "bisect", "collections", "contextlib", "copy", "dataclasses", "datetime", "decimal",
  "difflib", "enum", "fractions", "functools", "hashlib", "heapq", "hmac", "itertools", "json", "math", "operator",
  "pprint", "queue", "random", "re", "secrets", "statistics", "string", "struct", "textwrap", "threading", "time",
  "types", "typing", "unicodedata", "uuid", "weakref", "zlib", "concurrent", "graphlib", "numbers", "array", "logging", "traceback",
];

const PY_SAFETY = `
import ast, json, sys
SAFE = set(json.loads(sys.argv[1]))
BANNED_CALLS = {"open", "exec", "eval", "compile", "__import__", "__builtins__", "input", "breakpoint", "globals", "vars", "getattr", "setattr", "delattr"}
# 문자열로 속성을 꺼내 AST 검사를 비켜 가는 함수 (attrgetter("_os.system"), Formatter().get_field("0._os", ...))
BANNED_NAMES = BANNED_CALLS | {"attrgetter", "methodcaller", "get_field"}
# 내장 함수·모듈로 빠져나가는 통로. __name__·__class__ 같은 읽기는 예제에 흔하고 무해하다
# 속성 이름으로는 이것만 — re.compile·x.open 처럼 흔한 이름은 막지 않고 audit hook 에 맡긴다
BANNED_ATTRS = {"attrgetter", "methodcaller", "get_field", "__import__", "__self__", "__subclasses__", "__globals__", "__builtins__", "__code__", "__bases__", "__base__", "__mro__", "__dict__", "__getattribute__", "__loader__", "__spec__", "__reduce__", "__reduce_ex__", "f_globals", "f_builtins", "gi_frame", "cr_frame", "tb_frame", "f_back"}
def reason(code):
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return "syntax"
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            for a in n.names:
                if a.name not in SAFE: return "import " + a.name
        elif isinstance(n, ast.ImportFrom):
            if n.level: return "import ."
            # from urllib import parse → urllib.parse 로 본다
            for a in n.names:
                if a.name in BANNED_NAMES: return a.name
                if n.module not in SAFE and f"{n.module}.{a.name}" not in SAFE: return "import " + n.module
        elif isinstance(n, ast.Name) and n.id in BANNED_NAMES:
            return n.id
        elif isinstance(n, ast.Attribute) and n.attr in BANNED_ATTRS:
            return n.attr
    return None
print(json.dumps([reason(c) for c in json.load(sys.stdin)]))
`;

// 예제 앞에 붙여 실행하는 런타임 차단. 한 번 건 audit hook 은 python 코드로 뗄 수 없다.
// 막을 때는 PermissionError 를 던진다 — uuid 처럼 OSError 를 잡아 다른 길로 가는 표준 모듈이 그대로 동작하게.
const BLOCK_MARK = "example-run 차단";
const PY_GUARD = `
def _example_run_guard():
    import os, sys
    roots = tuple(os.path.realpath(p) + os.sep for p in {sys.prefix, sys.base_prefix, sys.exec_prefix, sys.base_exec_prefix, os.getcwd()})
    devs = {"/dev/null", "/dev/urandom"}
    write_flags = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_APPEND | os.O_TRUNC
    denied = ("subprocess.", "os.system", "os.exec", "os.spawn", "os.posix_spawn", "os.fork", "os.forkpty", "os.kill",
              "os.killpg", "os.remove", "os.unlink", "os.rmdir", "os.rename", "os.replace", "os.mkdir", "os.symlink",
              "os.link", "os.chmod", "os.chown", "os.truncate", "os.utime", "os.putenv", "os.unsetenv", "shutil.",
              "socket.connect", "socket.bind", "socket.sendto", "socket.sendmsg", "socket.getaddrinfo", "socket.gethostbyname",
              "ctypes.", "sys.addaudithook", "webbrowser.", "pty.")
    def hook(event, args):
        if event.startswith(denied):
            raise PermissionError("${BLOCK_MARK}: " + event)
        if event == "open":
            path, mode, flags = args
            if (isinstance(mode, str) and any(c in mode for c in "wax+")) or (mode is None and isinstance(flags, int) and flags & write_flags):
                raise PermissionError("${BLOCK_MARK}: open 쓰기")
            if isinstance(path, (str, bytes)):
                real = os.path.realpath(os.fsdecode(path))
                if real not in devs and not (real + os.sep).startswith(roots):
                    raise PermissionError("${BLOCK_MARK}: open " + real)
    sys.addaudithook(hook)
_example_run_guard()
del _example_run_guard
`;

/** 출력 비교용 정규화 — 줄 끝 공백과 빈 줄은 보지 않는다. */
export function normalizeOutput(s) {
  return s
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => l !== "")
    .join("\n");
}

/**
 * python 블록과 바로 뒤 출력 블록 쌍.
 * @returns {Array<{line: number, lang: string, code: string, expected: string}>} line = python 여는 펜스 행 (1-based)
 */
export function findExamplePairs(body) {
  return pairsOf(body, (lang) => lang === "python" || lang === "py");
}

function pairsOf(body, isCodeLang) {
  const lines = body.split("\n");
  const blocks = extractCodeBlocks(body);
  const pairs = [];
  for (let i = 0; i + 1 < blocks.length; i++) {
    const b = blocks[i];
    const next = blocks[i + 1];
    if (!isCodeLang(b.lang) || !OUTPUT_LANGS.has(next.lang)) continue;
    const end = b.line + b.code.split("\n").length + 1; // 닫는 펜스 행
    const between = lines.slice(end, next.line - 1).filter((l) => l.trim());
    if (between.length > 2 || between.some((l) => /^\s*#/.test(l))) continue;
    pairs.push({ line: b.line, lang: b.lang, code: b.code, expected: next.code });
  }
  return pairs;
}

// 실행 대조를 하지 않는 언어. bash·sh 는 뺐다 — 설치 명령 뒤 로그처럼 사람이 붙인 출력이 흔하고, 명령 출력은 환경마다 다르다
const UNCHECKED_LANGS = new Set([
  "javascript", "js", "jsx", "mjs", "typescript", "ts", "tsx", "kotlin", "kt", "java", "go", "golang",
  "rust", "rs", "swift", "csharp", "cs", "c#", "cpp", "c++", "c", "ruby", "rb", "php", "scala", "dart",
]);
// 표준 출력으로 무언가를 내보내는 호출 — 없으면 뒤 text 블록은 출력이 아니라 체크리스트·설명이다
const PRINTS = /\b(console\.(log|info|warn|error|table)|process\.stdout\.write|print(ln|f)?|fmt\.(Print|Fprint)\w*|System\.out\.\w+|puts|echo|Console\.Write\w*|std::cout|cout|dbg!)\s*[(<!]?/;

/**
 * python 이 아닌 언어의 예제 바로 뒤에 붙은 출력 블록 (cycle 1916).
 * 1915 는 python 의 외부 패키지 예제만 막았다. js/ts 등은 아예 실행하지 않으므로 출력 블록이 붙으면 전부 검증 안 된 추측이다 —
 * 활성 글 중 이렇게 생성된 쌍 3개 (ternlight·typesafe·trueforge) 가 모두 없는 패키지·지어낸 출력이었고, 1783·1784 에서 사람이 고쳤다.
 * 코드가 아무것도 출력하지 않으면 뒤 블록은 출력이 아니므로 넘긴다.
 * @returns {Array<{line: number, lang: string}>}
 */
export function findUncheckedLanguageOutputs(body) {
  return pairsOf(body, (lang) => UNCHECKED_LANGS.has(lang))
    .filter((p) => PRINTS.test(p.code))
    .map((p) => ({ line: p.line, lang: p.lang }));
}

function skipReasons(codes) {
  const r = spawnSync("python3", ["-I", "-c", PY_SAFETY, JSON.stringify(SAFE_MODULES)], {
    input: JSON.stringify(codes),
    encoding: "utf8",
  });
  if (r.error?.code === "ENOENT") return null;
  if (r.status !== 0) throw new Error(`예제 안전 검사 실행 실패: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

// stderr 를 stdout 과 같은 스트림에 순서대로 합친다 — 터미널에서 보이는 출력 (logging 기본 처리기는 stderr).
// 잡히지 않은 예외의 traceback 만 원래 stderr 로 보내 실행 오류·차단 판정은 그대로 둔다.
const PY_MERGE_STDERR = `
def _example_run_merge():
    import sys, traceback
    err = sys.stderr
    sys.stderr = sys.stdout
    sys.excepthook = lambda t, v, tb: traceback.print_exception(t, v, tb, file=err)
_example_run_merge()
del _example_run_merge
`;

function runOnce(code, cwd, { mergeStderr = false } = {}) {
  const prefix = mergeStderr ? `${PY_GUARD}\n${PY_MERGE_STDERR}` : PY_GUARD;
  const r = spawnSync("python3", ["-I", "-B", "-c", `${prefix}\n${code}`], {
    cwd,
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin", PYTHONHASHSEED: "0" },
    encoding: "utf8",
    timeout: TIMEOUT_MS,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error?.code === "ETIMEDOUT" || r.signal) return { error: `${TIMEOUT_MS / 1000}초 안에 끝나지 않음` };
  const blocked = (r.stderr || "").match(new RegExp(`PermissionError: (${BLOCK_MARK}: [^\\n]*)`));
  if (blocked) return { blocked: blocked[1] };
  if (r.status !== 0) {
    const last = (r.stderr || "").trim().split("\n").pop();
    return { error: `실행 오류: ${last}` };
  }
  return { stdout: r.stdout };
}

/**
 * @param {string} body
 * unpaired = 출력 블록 없이 무언가를 출력하는 실행 가능한 블록 (생성 시 출력 블록을 요구할 근거)
 * @returns {{mismatches: Array<{line: number, message: string}>, checked: number, skipped: Array<{line: number, reason: string}>, unpaired: number[]}}
 */
export function findOutputMismatches(body) {
  const pairs = findExamplePairs(body);
  const paired = new Set(pairs.map((p) => p.line));
  const lone = extractCodeBlocks(body).filter((b) => (b.lang === "python" || b.lang === "py") && !paired.has(b.line));
  const result = { mismatches: [], checked: 0, skipped: [], unpaired: [] };
  if (pairs.length === 0 && lone.length === 0) return result;
  const all = skipReasons([...pairs.map((p) => p.code), ...lone.map((b) => b.code)]);
  if (!all) {
    console.warn("⚠ python3 없음 — 예제 실행 대조 건너뜀");
    return result;
  }
  const reasons = all.slice(0, pairs.length);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "example-run-"));
  try {
    lone.forEach((b, k) => {
      if (all[pairs.length + k]) return;
      const r = runOnce(b.code, cwd);
      // 실행 오류는 앞 블록에 기대는 조각이라 보지 않는다
      if (!r.error && !r.blocked && normalizeOutput(r.stdout)) result.unpaired.push(b.line);
    });
    pairs.forEach((p, k) => {
      if (reasons[k]) return result.skipped.push({ line: p.line, reason: reasons[k] });
      const first = runOnce(p.code, cwd);
      if (first.blocked) return result.skipped.push({ line: p.line, reason: first.blocked });
      if (first.error) return result.mismatches.push({ line: p.line, message: first.error });
      const second = runOnce(p.code, cwd);
      if (second.blocked || second.error || normalizeOutput(second.stdout) !== normalizeOutput(first.stdout)) {
        return result.skipped.push({ line: p.line, reason: "실행마다 출력이 다름" });
      }
      result.checked++;
      if (normalizeOutput(first.stdout) === normalizeOutput(p.expected)) return;
      // 출력 블록이 logging 처럼 stderr 로 나간 줄까지 터미널 순서대로 적었으면 통과 (cycle 1853)
      const merged = runOnce(p.code, cwd, { mergeStderr: true });
      if (merged.stdout !== undefined && normalizeOutput(merged.stdout) === normalizeOutput(p.expected)) return;
      const actual = normalizeOutput(first.stdout).split("\n");
      const expected = normalizeOutput(p.expected).split("\n");
      const at = expected.findIndex((l, i) => l !== actual[i]);
      const diff = at === -1 ? (actual.length > expected.length ? expected.length : -1) : at;
      if (diff === -1) return;
      result.mismatches.push({
        line: p.line,
        message: `실행 출력이 바로 뒤 출력 블록과 다름 (${diff + 1}번째 줄: 출력 블록 ${JSON.stringify(expected[diff] ?? "(없음)")} / 실제 ${JSON.stringify(actual[diff] ?? "(없음)")})`,
      });
    });
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
  return result;
}

/**
 * 출력 블록이 붙었는데 import 때문에 실행 대조를 못 한 예제 (cycle 1915).
 * 생성 모델은 아무것도 실행하지 않으므로 이 출력은 검증 안 된 추측이다 — PySpark 글 2편(1914·1915)의 출력 표가 실제 show() 와 달랐고,
 * 그중 하나는 코드가 첫 줄부터 실패하는데도 정상 출력을 붙이고 있었다. 실행 대조가 되는 표준 모듈만 출력 블록을 허용한다.
 * 시간·난수로 출력이 흔들려 건너뛴 경우는 코드를 돌려 본 것이라 넣지 않는다.
 * @param {{skipped: Array<{line: number, reason: string}>}} run findOutputMismatches 결과
 * @returns {Array<{line: number, module: string}>}
 */
export function findUnverifiableOutputs(run) {
  return run.skipped
    .filter((s) => s.reason.startsWith("import "))
    .map((s) => ({ line: s.line, module: s.reason.slice("import ".length) }));
}
