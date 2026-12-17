import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { contrastRatio, parseColor } from "../src/lib/color-contrast";

// 화면 글자색이 바탕에 묻히지 않는지, 정의되지 않은 색 이름을 쓰지 않는지 본다.
// 배경 (cycle 1758): 다크 amber 버튼의 흰 글자가 2.35:1, 라이트 대시보드 배지가 2.2:1 이었고,
// /projects 는 어디에도 정의되지 않은 --text-secondary 를 12곳에서 써서 보조 글자가 본문과 같은 색으로 나왔다.
type Rgb = [number, number, number];
const SRC = fileURLToPath(new URL("../src", import.meta.url));
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => ({ name: f, text: readFileSync(join(SRC, f), "utf8") }));
const read = (name: string) => readFileSync(join(SRC, name), "utf8");

function vars(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`${selector} 블록 없음`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const rgb = (hex: string) => parseColor(hex) as Rgb;
const tint = (fg: Rgb, bg: Rgb, a: number) => fg.map((v, i) => v * a + bg[i] * (1 - a)) as Rgb;
/** 바탕 3종과 그 위 자기 색 틴트 중 가장 나쁜 대비 */
const worst = (fg: string, bgs: string[], alpha: number) =>
  Math.min(...bgs.flatMap((b) => [contrastRatio(rgb(fg), rgb(b)), contrastRatio(rgb(fg), tint(rgb(fg), rgb(b), alpha))]));

const globals = read("app/globals.css");
const dashboard = read("app/dashboard/dashboard.module.css");
const themes = [
  { theme: "다크", base: vars(globals, ":root"), status: vars(dashboard, ".root") },
  { theme: "라이트", base: vars(globals, '[data-theme="light"]'), status: vars(dashboard, ':global([data-theme="light"]) .root') },
];

describe.each(themes)("글자 대비 4.5:1 — $theme", ({ base, status }) => {
  const bgs = [base.bg, base.surface, base["surface-hover"]];

  it.each(["accent", "success", "warning", "error", "info"])("--%s 글자", (name) => {
    for (const b of bgs) expect(contrastRatio(rgb(base[name]), rgb(b)), b).toBeGreaterThanOrEqual(4.5);
    // bg-accent/10, bg-error/10 처럼 자기 색을 옅게 깐 상자는 --bg 와 --surface 위에서만 쓴다
    expect(worst(base[name], [base.bg, base.surface], 0.1)).toBeGreaterThanOrEqual(4.5);
  });

  it("accent 로 채운 버튼의 글자", () => {
    for (const fill of [base.accent, base["accent-hover"]]) {
      expect(contrastRatio(rgb(base["on-accent"]), rgb(fill)), fill).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("대시보드 상태 배지", () => {
    expect(Object.keys(status).sort()).toEqual(["d-empty", "d-gap", "d-low", "d-manual", "d-ok", "d-over", "d-scout"]);
    for (const [name, hex] of Object.entries(status)) {
      const alpha = /empty|manual/.test(name) ? 0.18 : 0.15; // dashboard.module.css 배지 배경과 같은 비율
      expect(worst(hex, bgs, alpha), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("색 이름", () => {
  it("var(--이름) 은 모두 정의돼 있다", () => {
    const defined = new Set(
      files.flatMap(({ text }) => [...text.matchAll(/(--[\w-]+)["']?\s*:|variable:\s*"(--[\w-]+)"/g)].map((m) => m[1] ?? m[2])),
    );
    const missing = files.flatMap(({ name, text }) =>
      // `--cat-${slug}` 처럼 조립하는 이름은 category-colors-sync.test.ts 가 본다
      [...text.matchAll(/var\((--[\w-]*\w)(?=[),\s])/g)].filter((m) => !defined.has(m[1])).map((m) => `${name}: ${m[1]}`),
    );
    expect(missing).toEqual([]);
  });

  // bg-black/50 (검색창 뒤 가림막)은 두 테마에서 같은 게 맞아 제외
  it("테마를 따르지 않는 색 클래스(text-green-400, text-white 등)를 쓰지 않는다", () => {
    const fixed = /\b(?:text|bg|border)-(?:white|(?:gray|red|green|yellow|purple|blue|amber|orange)-\d{2,3})\b/g;
    const found = files
      .filter(({ name }) => name.endsWith(".tsx"))
      .flatMap(({ name, text }) => [...text.matchAll(fixed)].map((m) => `${name}: ${m[0]}`));
    expect(found).toEqual([]);
  });
});
