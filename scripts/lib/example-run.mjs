/**
 * python 예제를 실제로 실행해 바로 뒤 출력 블록과 대조한다 (cycle 1810).
 *
 * 문법 검사(code-syntax.mjs)는 통과하지만 실행하면 주제의 동작이 일어나지 않는 예제가 gap-pull 글에서 반복됐다:
 * 분기 조건이 항상 참인 라우팅 (1804), 작업이 한 워커에만 몰리는 분배 (1808), 충돌이 한 번도 안 생기는 충돌 해결 (1809).
 * 생성 모델이 적은 "예상 출력" 과 실제 출력이 다르면 모델이 믿은 동작과 코드가 다르다는 뜻이다.
 *
 * 대상: ```python 블록 바로 뒤의 ```text 블록 (사이에 헤딩 없는 설명 2줄까지 허용).
 * 안전: 생성된 코드를 실행하므로 표준 라이브러리 중 파일·프로세스·네트워크를 건드리지 않는 모듈만 import 한 블록만 돌린다.
 *   open/exec/eval/__import__ 를 부르거나 __globals__·__subclasses__ 같은 탈출용 속성을 쓰면 건너뛴다. `python3 -I`, 빈 임시 폴더, PATH 만 있는 환경, 10초 제한.
 * 비결정: 두 번 실행해 출력이 다르면 (시간·난수) 대조하지 않는다.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractCodeBlocks } from "./code-syntax.mjs";

const OUTPUT_LANGS = new Set(["text", "", "plaintext", "output", "console"]);
const TIMEOUT_MS = 10_000;

// 실행해도 밖에 영향이 없는 모듈만. os·sys·subprocess·socket·shutil·pathlib·urllib·http 등은 일부러 뺐다
const SAFE_MODULES = [
  "abc", "asyncio", "base64", "bisect", "collections", "contextlib", "copy", "dataclasses", "datetime", "decimal",
  "difflib", "enum", "fractions", "functools", "hashlib", "heapq", "hmac", "itertools", "json", "math", "operator",
  "pprint", "queue", "random", "re", "secrets", "statistics", "string", "struct", "textwrap", "threading", "time",
  "types", "typing", "uuid", "weakref", "zlib", "concurrent", "graphlib", "numbers", "array", "logging", "traceback",
];

const PY_SAFETY = `
import ast, json, sys
SAFE = set(json.loads(sys.argv[1]))
BANNED_CALLS = {"open", "exec", "eval", "compile", "__import__", "__builtins__", "input", "breakpoint", "globals", "vars", "getattr", "setattr", "delattr"}
# 내장 함수·모듈로 빠져나가는 통로. __name__·__class__ 같은 읽기는 예제에 흔하고 무해하다
BANNED_ATTRS = {"__subclasses__", "__globals__", "__builtins__", "__code__", "__bases__", "__base__", "__mro__", "__dict__", "__getattribute__", "__loader__", "__spec__", "__reduce__", "__reduce_ex__", "f_globals", "f_builtins", "gi_frame", "cr_frame", "tb_frame", "f_back"}
def reason(code):
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return "syntax"
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            for a in n.names:
                if a.name.split(".")[0] not in SAFE: return "import " + a.name
        elif isinstance(n, ast.ImportFrom):
            if n.level or (n.module or "").split(".")[0] not in SAFE: return "import " + (n.module or ".")
        elif isinstance(n, ast.Name) and n.id in BANNED_CALLS:
            return n.id
        elif isinstance(n, ast.Attribute) and n.attr in BANNED_ATTRS:
            return n.attr
    return None
print(json.dumps([reason(c) for c in json.load(sys.stdin)]))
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
 * @returns {Array<{line: number, code: string, expected: string}>} line = python 여는 펜스 행 (1-based)
 */
export function findExamplePairs(body) {
  const lines = body.split("\n");
  const blocks = extractCodeBlocks(body);
  const pairs = [];
  for (let i = 0; i + 1 < blocks.length; i++) {
    const b = blocks[i];
    const next = blocks[i + 1];
    if ((b.lang !== "python" && b.lang !== "py") || !OUTPUT_LANGS.has(next.lang)) continue;
    const end = b.line + b.code.split("\n").length + 1; // 닫는 펜스 행
    const between = lines.slice(end, next.line - 1).filter((l) => l.trim());
    if (between.length > 2 || between.some((l) => /^\s*#/.test(l))) continue;
    pairs.push({ line: b.line, code: b.code, expected: next.code });
  }
  return pairs;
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

function runOnce(code, cwd) {
  const r = spawnSync("python3", ["-I", "-c", code], {
    cwd,
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin", PYTHONHASHSEED: "0" },
    encoding: "utf8",
    timeout: TIMEOUT_MS,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error?.code === "ETIMEDOUT" || r.signal) return { error: `${TIMEOUT_MS / 1000}초 안에 끝나지 않음` };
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
      if (!r.error && normalizeOutput(r.stdout)) result.unpaired.push(b.line);
    });
    pairs.forEach((p, k) => {
      if (reasons[k]) return result.skipped.push({ line: p.line, reason: reasons[k] });
      const first = runOnce(p.code, cwd);
      if (first.error) return result.mismatches.push({ line: p.line, message: first.error });
      const second = runOnce(p.code, cwd);
      if (second.error || normalizeOutput(second.stdout) !== normalizeOutput(first.stdout)) {
        return result.skipped.push({ line: p.line, reason: "실행마다 출력이 다름" });
      }
      result.checked++;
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
