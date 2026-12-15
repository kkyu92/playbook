import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { CATEGORY_COLORS, categoryColor } from "../src/lib/schema";

// globals.css 의 --cat-<slug> 와 schema.ts CATEGORY_COLORS (캔버스·OG 용 HEX) 가 어긋나지 않게 한다.
// 배경: OG 이미지가 색 표를 따로 들고 있다가 android-ai 가 빠져 옛 accent 색으로 나가던 사례 (cycle 1735).
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`globals.css 에 ${selector} 블록 없음`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--cat-([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[m[1]] = m[2].toLowerCase();
  return vars;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// OKLab 좌표 — 두 색이 눈에 얼마나 달라 보이는지 거리로 비교하기 위함.
function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function closestPair(colors: Record<string, string>): { pair: string; distance: number } {
  const keys = Object.keys(colors);
  let best = { pair: "", distance: Infinity };
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const [a, b] = [oklab(colors[keys[i]]), oklab(colors[keys[j]])];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (distance < best.distance) best = { pair: `${keys[i]} ↔ ${keys[j]}`, distance };
    }
  }
  return best;
}

function tint(fg: string, bg: string, alpha: number): string {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => Math.round(parseInt(fg.slice(i, i + 2), 16) * alpha + parseInt(bg.slice(i, i + 2), 16) * (1 - alpha)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

describe("카테고리 색 — schema.ts ↔ globals.css", () => {
  const dark = block(":root");
  const light = block('[data-theme="light"]');

  it("다크(:root) 값이 CATEGORY_COLORS 와 키·값 모두 일치", () => {
    expect(dark).toEqual(CATEGORY_COLORS);
  });

  it("라이트 블록이 모든 카테고리를 덮는다", () => {
    expect(Object.keys(light).sort()).toEqual(Object.keys(CATEGORY_COLORS).sort());
  });

  it("라이트 값은 밝은 배경(#fafafa) 위 글자 대비 4.5:1 이상", () => {
    for (const [slug, hex] of Object.entries(light)) {
      expect(contrast(hex, "#fafafa"), slug).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("라이트 값은 자기 색 15% 틴트 칩 위에서도 글자 대비 4.5:1 이상", () => {
    for (const [slug, hex] of Object.entries(light)) {
      expect(contrast(hex, tint(hex, "#ffffff", 0.15)), slug).toBeGreaterThanOrEqual(4.5);
    }
  });

  // 기준을 고정 숫자가 아니라 다크 팔레트로 잡는다: 라이트에서 가장 헷갈리는 쌍이 다크에서 가장 헷갈리는 쌍보다
  // 더 비슷하면 안 된다. cycle 1735 가 명도만 일괄로 내려 세 쌍이 사실상 같은 색이 됐던 것을 막는다.
  it("라이트에서 가장 가까운 두 색도 다크의 가장 가까운 두 색보다 멀다", () => {
    const d = closestPair(dark);
    const l = closestPair(light);
    expect(l.distance, `라이트 ${l.pair} vs 다크 ${d.pair}`).toBeGreaterThanOrEqual(d.distance);
  });

  it("categoryColor() 는 정의된 CSS 변수만 가리킨다", () => {
    for (const slug of Object.keys(CATEGORY_COLORS)) {
      expect(categoryColor(slug)).toBe(`var(--cat-${slug})`);
    }
    expect(categoryColor("journal")).toBeUndefined();
  });
});
