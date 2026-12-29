#!/usr/bin/env node
/**
 * 실화면 smoke — 떠 있는 서버를 headless Chrome 으로 열어 lint·타입·테스트가 못 보는 것만 확인한다.
 *
 *   1. 테마 전환: 지식 그래프 배경이 --bg 를 따라 바뀌는가
 *   2. 검색창: Cmd+K 열기 → 입력 → 화살표 선택 → 추가 입력 시 선택 초기화 → 다시 열면 빈 검색어 → Enter 이동
 *   3. 엔트리: Mermaid 가 두 테마에서 모두 그려지는가, 코드 복사 버튼·표 스크롤 래퍼가 붙었는가
 *   4. 터치 기기: hover 가 없어도 코드 복사 버튼이 보이는가
 *   5. 좁은 화면: 지정한 폭에서 페이지가 옆으로 넘치지 않는가
 *
 * 사용:  pnpm exec next dev -p 3457  (다른 터미널)
 *        node scripts/ui-smoke.mjs [--base http://localhost:3457] [--width 390] [--shots <dir>] [--entry <category>/<slug>]
 *
 * 의존성 없음 — Node 22+ 내장 WebSocket 으로 Chrome DevTools Protocol 을 직접 쓴다.
 * Chrome 은 CHROME_PATH → Playwright 캐시의 headless shell → 설치된 Google Chrome 순으로 찾는다.
 * 실패 항목이 있으면 exit 1.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { findQuizEntry, resolveEntry } from "./lib/ui-smoke-entry.mjs";
import { isArchived } from "./lib/entry-status.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const BASE = opt("base", "http://localhost:3457").replace(/\/$/, "");
const NARROW = Number(opt("width", "390")); // 기본 390 = 현행 아이폰 기본 폭. 다른 폭은 --width 로.
const SHOTS = opt("shots", null);
const entry = resolveEntry(
  opt("entry", "prompt-engineering/llm-prompt-caching-cost-optimization-patterns"),
  join(import.meta.dirname, "..", "content"),
);
if (entry.error) {
  console.error(entry.error);
  process.exit(2);
}
const MERMAID_ENTRY = entry.path;
const NARROW_PAGES = ["/", "/wiki", MERMAID_ENTRY, "/dashboard", "/timeline", "/harness-journal", "/projects"]; // admin 은 로그인이 필요해 제외

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()) {
      for (const sub of readdirSync(join(cache, dir))) {
        const bin = join(cache, dir, sub, "chrome-headless-shell");
        if (existsSync(bin)) return bin;
      }
    }
  }
  const app = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return existsSync(app) ? app : null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const chromePath = findChrome();
if (!chromePath) {
  console.error("Chrome 을 찾지 못했습니다. CHROME_PATH 를 지정하세요.");
  process.exit(2);
}
try {
  await fetch(BASE, { signal: AbortSignal.timeout(10000) });
} catch {
  console.error(`${BASE} 에 연결할 수 없습니다. 먼저 서버를 띄우세요 (예: pnpm exec next dev -p 3457).`);
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), "ui-smoke-"));
const chrome = spawn(
  chromePath,
  ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let ws;
let seq = 0;
const pending = new Map();
const pageErrors = [];
// Chrome 이나 DevTools 연결이 도중에 끊기면 대기 중인 요청은 응답이 영영 안 온다. 그대로 두면 이벤트 루프가
// 비어 Node 가 "unsettled top-level await" (exit 13) 로 끝나 결과 줄도 finally 정리(프로필 폴더 삭제)도 없다 (cycle 2006).
let gone = null;
const failAll = (err) => {
  gone ??= err;
  for (const p of pending.values()) p.reject(gone);
  pending.clear();
};
chrome.on("exit", (code, sig) => failAll(new Error(`Chrome 이 도중에 종료됐습니다 (${sig ?? `code ${code}`})`)));
const SEND_TIMEOUT_MS = 30000; // until() 한 번의 최대 대기(60회 × 500ms)와 같은 상한 — 이보다 오래 걸리는 CDP 호출은 없다

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    if (gone) return reject(gone);
    const n = ++seq;
    const timer = setTimeout(() => {
      pending.delete(n);
      reject(new Error(`${method} 응답이 ${SEND_TIMEOUT_MS / 1000}초 안에 오지 않았습니다`));
    }, SEND_TIMEOUT_MS);
    const settle = (fn) => (v) => { clearTimeout(timer); fn(v); };
    pending.set(n, { resolve: settle(resolve), reject: settle(reject) });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const ev = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const evJson = async (expression) => JSON.parse(await ev(`JSON.stringify(${expression})`));
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(SHOTS, name), Buffer.from(r.data, "base64"));
};
const key = async (k, code, vk, modifiers = 0) => {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk, modifiers });
};
/** 조건이 참이 될 때까지 기다린다. 끝내 안 되면 false. */
const until = async (expression, tries = 60) => {
  for (let i = 0; i < tries; i++) {
    if (await ev(expression).catch(() => false)) return true;
    if (gone) throw gone; // 연결이 끊겼으면 남은 시도는 전부 실패 — 바로 중단해 원인을 보고한다
    await sleep(500);
  }
  return false;
};
const go = async (path, readyExpr) => {
  await send("Page.navigate", { url: BASE + path });
  const ok = await until(`document.readyState === 'complete' && (${readyExpr})`);
  await sleep(1000);
  return ok;
};
const setWidth = (width, mobile) =>
  send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile });
const toggleTheme = () => ev(`document.querySelector('button[aria-label="Toggle theme"]').click()`);

const GRAPH = `(() => {
  const c = document.querySelector('canvas');
  const norm = (v) => { const d = document.createElement('i'); d.style.color = v; document.body.append(d); const o = getComputedStyle(d).color; d.remove(); return o; };
  return { theme: document.documentElement.getAttribute('data-theme'),
    canvasBg: c ? getComputedStyle(c).backgroundColor : null,
    bg: norm(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()) };
})()`;
const DIALOG = `(() => {
  const input = document.querySelector('input[placeholder="검색..."]');
  if (!input) return { open: false };
  const rows = [...input.closest('.relative').querySelectorAll('.max-h-80 button')];
  return { open: true, query: input.value, focused: document.activeElement === input, n: rows.length,
    selected: rows.findIndex((b) => b.className.split(' ').includes('bg-surface')) };
})()`;
const MERMAID = `({ rendered: document.querySelectorAll('.mermaid-rendered svg').length,
  pending: document.querySelectorAll('.mermaid-block').length,
  failed: [...document.querySelectorAll('p')].filter((p) => p.textContent === 'Mermaid 에러').length,
  bg: getComputedStyle(document.querySelector('.mermaid-rendered') ?? document.body).backgroundColor })`;

try {
  // --remote-debugging-port=0 → Chrome 이 고른 포트를 stderr 에서 읽는다 (고정 포트 충돌 방지)
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome 이 디버깅 포트를 열지 않았습니다")), 15000);
    chrome.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });
  const port = new URL(wsUrl).port;
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("DevTools WebSocket 연결 실패"));
  });
  ws.onclose = () => failAll(new Error("DevTools 연결이 도중에 끊겼습니다"));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const p = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) p.reject(new Error(d.error.message));
      else p.resolve(d.result);
    } else if (d.method === "Runtime.exceptionThrown") {
      const x = d.params.exceptionDetails;
      pageErrors.push((x.exception?.description ?? x.text).slice(0, 200));
    } else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") {
      pageErrors.push(d.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200));
    }
  };
  await send("Runtime.enable");
  await send("Page.enable");

  // 1. 테마 전환 — 지식 그래프
  await setWidth(1280, false);
  check("홈: 지식 그래프 캔버스가 뜬다", await go("/", "!!document.querySelector('canvas')"));
  await sleep(1500);
  const g1 = await evJson(GRAPH);
  await toggleTheme();
  await sleep(1200);
  const g2 = await evJson(GRAPH);
  await shot("graph-toggled.png");
  await toggleTheme();
  await sleep(1200);
  const g3 = await evJson(GRAPH);
  check("테마 전환: data-theme 이 바뀐다", g1.theme !== g2.theme && g1.theme === g3.theme, `${g1.theme} → ${g2.theme} → ${g3.theme}`);
  check(
    "테마 전환: 그래프 배경이 매번 --bg 와 같다",
    [g1, g2, g3].every((g) => g.canvasBg === g.bg) && g1.canvasBg !== g2.canvasBg,
    `${g1.canvasBg} → ${g2.canvasBg} → ${g3.canvasBg}`,
  );

  // 2. 검색창
  // 검색 목록은 검색창을 열 때 /search-index.json 으로 받는다. 페이지 HTML 에 실리면 글 수에 비례해 모든 페이지가 무거워진다 (cycle 1837)
  const homeHtml = await (await fetch(`${BASE}/`)).text();
  const listed = (homeHtml.match(/\\?"tags\\?":\[/g) || []).length;
  check("검색창: 검색 목록이 페이지 HTML 에 실리지 않는다", listed < 50, `홈 HTML ${Math.round(homeHtml.length / 1024)}KB, tags 배열 ${listed}개`);
  // 보관(archived) 글은 목록·검색에서 빠지는데 홈 그래프에만 349개 노드로 남아 있었다 (cycle 1838)
  const archivedIds = JSON.parse(readFileSync("src/generated/content-manifest.json", "utf-8"))
    .entries.filter(isArchived).map((e) => e.slug);
  const archivedOnHome = archivedIds.filter((id) => homeHtml.includes(`\\"id\\":\\"${id}\\"`) || homeHtml.includes(`"id":"${id}"`));
  check("홈: 그래프에 보관 글 노드가 없다", archivedOnHome.length === 0, `보관 글 ${archivedIds.length}편 중 ${archivedOnHome.length}개 노출`);
  await key("k", "KeyK", 75, 4);
  await sleep(400);
  const s1 = await evJson(DIALOG);
  check("검색창: Cmd+K 로 열리고 입력칸에 포커스", s1.open && s1.focused && s1.query === "");
  await send("Input.insertText", { text: "claude" });
  await sleep(400);
  await key("ArrowDown", "ArrowDown", 40);
  await key("ArrowDown", "ArrowDown", 40);
  await sleep(200);
  const s2 = await evJson(DIALOG);
  check("검색창: 화살표로 선택이 움직인다", s2.n > 2 && s2.selected === 2, `결과 ${s2.n}건, 선택 ${s2.selected}`);
  await send("Input.insertText", { text: " code" });
  await sleep(400);
  const s3 = await evJson(DIALOG);
  check("검색창: 더 입력하면 선택이 첫 줄로 돌아간다", s3.selected === 0 && s3.query === "claude code");
  await key("Escape", "Escape", 27);
  await sleep(300);
  const closed = !(await evJson(DIALOG)).open;
  await key("k", "KeyK", 75, 4);
  await sleep(400);
  const s4 = await evJson(DIALOG);
  check("검색창: ESC 로 닫히고 다시 열면 빈 검색어", closed && s4.open && s4.query === "" && s4.selected === 0);
  await send("Input.insertText", { text: "claude" });
  await sleep(400);
  await key("Enter", "Enter", 13);
  check("검색창: Enter 로 엔트리로 이동", await until("location.pathname.startsWith('/wiki/')", 40), await ev("location.pathname"));

  // 검색창은 layout 이 모든 페이지에 하나 둔다. 페이지가 따로 또 두면 Cmd+K 에 둘이 겹쳐 열린다 (cycle 1836 /timeline)
  check("타임라인: 페이지가 뜬다", await go("/timeline", "!!document.querySelector('main h1')"));
  await key("k", "KeyK", 75, 4);
  await sleep(400);
  const dialogs = await ev(`document.querySelectorAll('input[placeholder="검색..."]').length`);
  await shot("timeline-search.png");
  check("타임라인: Cmd+K 로 검색창이 하나만 열린다", dialogs === 1, `${dialogs}개`);
  await key("Escape", "Escape", 27);

  // 3. 엔트리 — Mermaid 두 테마, 코드 복사 버튼, 표 래퍼
  check("엔트리: Mermaid 가 그려진다", await go(MERMAID_ENTRY, "!!document.querySelector('.mermaid-rendered svg')"));
  const m1 = await evJson(MERMAID);
  await toggleTheme();
  await sleep(2500);
  const m2 = await evJson(MERMAID);
  await shot("entry-toggled.png");
  check(
    "엔트리: 테마를 바꿔도 Mermaid 가 에러 없이 다시 그려진다",
    m1.rendered > 0 && m2.rendered === m1.rendered && m1.failed + m2.failed + m2.pending === 0 && m1.bg !== m2.bg,
    `${m1.rendered}개, 배경 ${m1.bg} → ${m2.bg}`,
  );
  // Shiki 는 줄 사이에 줄바꿈 문자를 넣는다. .line 을 block 으로 만들면 줄 간격이 두 배가 된다 (cycle 1767)
  const pitch = await evJson(`[...document.querySelectorAll('.prose-custom pre code')]
    .map((c) => ({ rows: c.textContent.replace(/\\n$/, '').split('\\n').length, h: c.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(c).lineHeight) }))
    .filter((c) => c.rows >= 5).map((c) => c.h / (c.rows * c.lh))`);
  check("엔트리: 코드 블록 줄 간격이 한 줄 높이와 같다", pitch.length > 0 && pitch.every((r) => r > 0.8 && r < 1.2), `높이 비율 ${pitch.map((r) => r.toFixed(2)).join(", ")}`);
  // Tailwind preflight 가 목록 표시를 지운다. 엔트리마다 목록 종류가 달라 본문에 직접 넣어 계산된 값을 본다 (cycle 1775)
  const lists = await evJson(`(() => {
    const box = document.createElement('div');
    box.innerHTML = '<ul><li>a</li></ul><ol><li>b</li></ol><ul class="contains-task-list"><li>c</li></ul>';
    document.querySelector('.prose-custom').append(box);
    const styles = [...box.children].map((el) => getComputedStyle(el).listStyleType);
    box.remove();
    return styles;
  })()`);
  check("엔트리: 목록에 글머리표와 번호가 보인다", lists.join() === "disc,decimal,none", lists.join(", "));
  // preflight 는 제목의 크기와 굵기도 지운다. h4 는 본문과 구별되지 않았다 (cycle 1778)
  const heads = await evJson(`(() => {
    const box = document.createElement('div');
    box.innerHTML = '<h1>a</h1><h2>a</h2><h3>a</h3><h4>a</h4><h5>a</h5><p>a</p>';
    document.querySelector('.prose-custom').append(box);
    const styles = [...box.children].map((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), weight: Number(getComputedStyle(el).fontWeight) }));
    box.remove();
    return styles;
  })()`);
  const bodyText = heads.pop();
  check(
    "엔트리: 제목이 단계마다 본문과 구별된다",
    heads.every((h, i) => h.weight > bodyText.weight && h.size >= bodyText.size && (i === 0 || h.size <= heads[i - 1].size)),
    heads.map((h, i) => `h${i + 1} ${h.size}px/${h.weight}`).join(", "),
  );
  // 목차로 이동한 제목이 화면 위에 붙은 헤더 뒤로 숨지 않는가 (cycle 1778)
  await ev(`document.querySelectorAll('nav[data-toc] a')[1].click()`);
  await sleep(1500);
  const jump = await evJson(`({ header: document.querySelector('header').getBoundingClientRect().bottom,
    top: document.querySelectorAll('.prose-custom h2, .prose-custom h3')[1].getBoundingClientRect().top })`);
  check("엔트리: 목차로 이동한 제목이 헤더에 가리지 않는다", jump.top >= jump.header && jump.top < 450, `헤더 아래끝 ${jump.header}px, 제목 ${Math.round(jump.top)}px`);
  const mdx = await evJson(`({ pre: document.querySelectorAll('.prose-custom pre').length,
    copy: [...document.querySelectorAll('.prose-custom .group > button')].length,
    table: document.querySelectorAll('.prose-custom table').length,
    wrapped: document.querySelectorAll('.prose-custom .table-scroll > table').length })`);
  check("엔트리: 코드 블록마다 복사 버튼이 붙는다", mdx.pre > 0 && mdx.copy === mdx.pre, `코드 ${mdx.pre} / 버튼 ${mdx.copy}`);
  check("엔트리: 표가 스크롤 래퍼 안에 있다", mdx.table === mdx.wrapped, `표 ${mdx.table} / 래퍼 ${mdx.wrapped}`);

  // 3-1. 퀴즈 — 브라우저에 남은 저장값이 깨졌거나 문항 수가 바뀌어도 퀴즈가 뜨는가.
  // 저장값을 검사 없이 복원해 렌더 중 TypeError 로 페이지가 깨졌다 (cycle 1970)
  const QUIZ_ENTRY = findQuizEntry(join(import.meta.dirname, "..", "content"));
  if (!QUIZ_ENTRY) {
    check("퀴즈: 퀴즈가 달린 글이 있다", false, "content/ 에 보관되지 않은 퀴즈 글 없음");
  } else {
    const quizKey = `quiz:state:${QUIZ_ENTRY.replace(/^\/wiki\//, "")}`;
    const QUIZ_READY = "[...document.querySelectorAll('section[aria-labelledby^=\"quiz-\"] button')].some((b) => b.textContent.includes('제출하고 채점'))";
    for (const [name, raw] of [["모양이 깨진 값", '{"submitted":true}'], ["문항 수가 다른 값", '{"selections":{"0":0},"submitted":true,"total":99}']]) {
      await ev(`localStorage.setItem(${JSON.stringify(quizKey)}, ${JSON.stringify(raw)})`);
      const before = pageErrors.length;
      const shown = await go(QUIZ_ENTRY, QUIZ_READY);
      const left = await ev(`localStorage.getItem(${JSON.stringify(quizKey)})`);
      check(`퀴즈: 저장값이 ${name}이어도 새 퀴즈로 뜬다`, shown && pageErrors.length === before && left === null, `${QUIZ_ENTRY}, 남은 값 ${left}`);
    }
  }

  // 4. 터치 기기 — hover 로만 나타나는 버튼은 휴대폰에서 투명한 채로 남는다
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await setWidth(NARROW, true);
  await sleep(400);
  const touchOpacity = await ev(`getComputedStyle(document.querySelector('.prose-custom .group > button')).opacity`);
  const noHover = await ev(`matchMedia("(hover: none)").matches`); // 에뮬레이션이 실제로 먹었는지
  check("터치 기기: 코드 복사 버튼이 hover 없이도 보인다", noHover && touchOpacity === "1", `hover 없음 ${noHover}, opacity ${touchOpacity}`);
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });

  // 5. 좁은 화면 — 문서 폭이 화면 폭을 넘지 않는가 (mobile 에뮬레이션은 넘치면 화면을 넓혀 버려 숨긴다 → 끈 채로 잰다)
  await setWidth(NARROW, false);
  for (const path of NARROW_PAGES) {
    await go(path, "!!document.querySelector('main, canvas')");
    const o = await evJson("({ vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth })");
    await shot(`narrow${path.replace(/\//g, "_")}.png`);
    check(`좁은 화면 ${NARROW}px: ${path} 가 옆으로 넘치지 않는다`, o.sw <= o.vw, o.sw > o.vw ? `${o.sw - o.vw}px 넘침` : "");
  }

  check("페이지 콘솔 에러 없음", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("smoke 실행", false, e.message);
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} 통과`);
process.exit(failed ? 1 : 0);
