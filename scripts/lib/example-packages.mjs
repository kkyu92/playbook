/**
 * 예제가 쓰는 패키지가 npm / PyPI 에 실제로 있는지 확인한다.
 *
 * cycle 1783: 제품은 실제로 있는데 패키지 이름만 지어낸 활성 글이 여럿 있었다 (@spanlens/node → 실제는
 * @spanlens/sdk, ternlight → @ternlight/mini). 문법은 맞아 다른 검사를 모두 통과한다. 비어 있는 이름은
 * 누구나 등록할 수 있어서, 글을 따라 설치하면 남이 올린 코드를 실행하게 된다.
 *
 * 한계: 이름이 있다고 해서 글이 말하는 그 제품이라는 뜻은 아니다. Python 은 import 이름과 패키지 이름이
 * 달라 (yaml → PyYAML) 설치 명령만 본다.
 */
import { builtinModules } from "node:module";
import { extractCodeBlocks } from "./code-syntax.mjs";

const JS_LANGS = new Set(["js", "jsx", "mjs", "cjs", "javascript", "ts", "tsx", "typescript"]);
// 설치 명령은 셸 문법과 무관하게 같은 꼴이라 bash 가 아닌 셸도 본다 (cycle 1991: ```fish·```powershell 의 npm install 을 건너뜀)
const SHELL_LANGS = new Set(["bash", "sh", "shell", "zsh", "console", "fish", "powershell", "ps", "ps1", "pwsh", "nushell", "nu"]);
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(["'])([^"'\n]+)\1/g;
// 그룹: 1 npm 설치 / 2 npm 일회 실행 / 3 npm create / 4 PyPI 설치 / 5 PyPI 일회 실행 / 6 인자.
// 일회 실행(npx·dlx·exec·bun x)은 첫 단어만 패키지다 — 뒤는 그 명령의 인자 (cycle 1989: pnpm dlx 를 설치로
// 읽어 `shadcn add sidebar-07` 의 블록 이름을 npm 패키지로 조회, 404 로 정상 예제를 거부했다).
const INSTALL_RE =
  /(?:^|[\s$`(])(?:(npm\s+(?:install|i|add)|pnpm\s+(?:add|install|i)|yarn\s+(?:global\s+)?add|bun\s+add)|(npx|bunx|bun\s+x|pnpm\s+dlx|yarn\s+dlx|npm\s+exec)|((?:npm|pnpm|yarn|bun)\s+(?:create|init))|(pip3?\s+install|uv\s+add|uv\s+pip\s+install|uv\s+tool\s+install|pipx\s+install)|(uvx|pipx\s+run|uv\s+tool\s+run))(?=\s)([^\n`&|;#)]*)/g;
const VALUE_OPTIONS = new Set([
  "--workspace", "--registry", "--prefix", "--index-url", "-i", "--extra-index-url", "--find-links", "-f",
  "-t", "--target", "-r", "--requirement", "-c", "--constraint", "-e", "--editable", "--python", "--filter",
]);
const NPM_NAME = /^(@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*|[a-z0-9][\w.-]*)(@[^\s/]+)?$/;
const PYPI_NAME = /^([A-Za-z0-9][\w.-]*)(\[[^\]]*\])?([=<>~!@].*)?$/;

function fromSpecifier(spec) {
  if (/^([./~#]|@\/|node:|https?:)/.test(spec)) return null;
  const parts = spec.split("/");
  const name = spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
  if (builtinModules.includes(name)) return null;
  return NPM_NAME.test(name) ? name : null;
}

function fromInstallArgs(args, { registry, single, create = false }) {
  const out = [];
  const words = args.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/^["']|["']$/g, ""));
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.startsWith("-")) {
      // npm 의 -i 는 값이 없다, -w 는 워크스페이스 이름을 받는다
      if (registry === "npm" ? w === "-w" || (VALUE_OPTIONS.has(w) && !/^-[a-z]$/.test(w)) : VALUE_OPTIONS.has(w)) i++;
      continue;
    }
    const m = (registry === "npm" ? NPM_NAME : PYPI_NAME).exec(w) ?? (create ? /^(@[a-z0-9][\w.-]*)(@[^\s/]+)?$/.exec(w) : null);
    if (m && !/\.(txt|tgz|whl|toml|gz)$/.test(w)) {
      out.push(registry === "npm" ? m[1] : m[1].toLowerCase().replace(/[-_.]+/g, "-"));
    }
    if (single) break; // npx <패키지> <그 명령의 인자...>
  }
  return out;
}

/** `npm create x` 는 create-x, `@scope` 는 @scope/create, `@scope/x` 는 @scope/create-x 를 실행한다 */
function createPackage(name) {
  if (!name.startsWith("@")) return `create-${name}`;
  const [scope, rest] = name.split("/");
  return rest ? `${scope}/create-${rest}` : `${scope}/create`;
}

/** @returns {{registry: "npm"|"pypi", name: string}[]} 등장 순, 중복 제거 */
export function extractExamplePackages(body) {
  const found = new Map();
  const add = (registry, name) => name && found.set(`${registry}:${name}`, { registry, name });
  const scanInstall = (text) => {
    for (const [, npm, npx, create, _pip, uvx, args] of text.matchAll(INSTALL_RE)) {
      const registry = npm || npx || create ? "npm" : "pypi";
      for (const n of fromInstallArgs(args, { registry, single: Boolean(npx || create || uvx), create: Boolean(create) })) {
        add(registry, create ? createPackage(n) : n);
      }
    }
  };
  for (const { lang, code } of extractCodeBlocks(body)) {
    if (JS_LANGS.has(lang)) for (const m of code.matchAll(IMPORT_RE)) add("npm", fromSpecifier(m[2]));
    if (SHELL_LANGS.has(lang)) scanInstall(code);
  }
  const prose = String(body || "").replace(/^(`{3,})[^\n]*\n[\s\S]*?^\1`*\s*$/gm, "");
  for (const [, code] of prose.matchAll(/`([^`\n]+)`/g)) scanInstall(code);
  return [...found.values()];
}

const urlOf = ({ registry, name }) =>
  registry === "npm"
    ? `https://registry.npmjs.org/${encodeURIComponent(name)}`
    : `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;

/**
 * 404 만 "없음" 이다. 장애·시간 초과는 unknown 으로 돌려준다 — 레지스트리 장애로 글 생성을 막지 않되,
 * 확인 못 한 것을 확인했다고 하지도 않는다.
 */
export async function findMissingPackages(body, { fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
  const missing = [];
  const unknown = [];
  await Promise.all(
    extractExamplePackages(body).map(async (pkg) => {
      try {
        const res = await fetchImpl(urlOf(pkg), { method: "HEAD", signal: AbortSignal.timeout(timeoutMs) });
        if (res.status === 404) missing.push(pkg);
        else if (res.status !== 200) unknown.push(pkg);
      } catch {
        unknown.push(pkg);
      }
    }),
  );
  return { missing, unknown };
}

const ASSUMED = /(?:\/\/|#|\/\*).*(?:가정|가상|hypothetical|fictional|imaginary)/i;
const PACKAGE_IMPORT = /^\s*(?:import\s.*from\s*["'](?![./~#]|@\/)|(?:const|let|var)\s.*require\(\s*["'](?![./~#])|from\s+[A-Za-z_][\w.]*\s+import\s|import\s+[A-Za-z_][\w.]*)/;

/**
 * import 해 놓고 주석에 "가정된 SDK", "Hypothetical" 이라고 적은 줄. 이름이 우연히 레지스트리에 있거나
 * Python import 라 findMissingPackages 가 못 보는 것도 글 스스로 지어냈다고 밝힌 셈이다 (cycle 1784).
 */
export function findAssumedImports(body) {
  return extractCodeBlocks(body).flatMap(({ code }) =>
    code.split("\n").filter((l) => PACKAGE_IMPORT.test(l) && ASSUMED.test(l)).map((l) => l.trim()),
  );
}
