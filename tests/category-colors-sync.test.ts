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

  it("categoryColor() 는 정의된 CSS 변수만 가리킨다", () => {
    for (const slug of Object.keys(CATEGORY_COLORS)) {
      expect(categoryColor(slug)).toBe(`var(--cat-${slug})`);
    }
    expect(categoryColor("journal")).toBeUndefined();
  });
});
