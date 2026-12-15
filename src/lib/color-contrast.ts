// 배경색 위에 올릴 글자색 고르기 (WCAG 상대 휘도 기준).
// Mermaid 다이어그램처럼 배경색이 콘텐츠마다 달라 CSS 변수만으로 정할 수 없는 곳에서 쓴다.

/** 어두운 글자 / 밝은 글자 — globals.css 의 라이트·다크 `--text` 와 같은 값. */
export const TEXT_DARK = "#1a1a2e";
export const TEXT_LIGHT = "#e8e9eb";

type Rgb = [number, number, number];

/** `#rgb`, `#rrggbb`, `rgb(r, g, b)`, `rgba(r, g, b, a)` 를 읽는다. 투명·해석 불가는 null. */
export function parseColor(input: string): Rgb | null {
  const s = input.trim().toLowerCase();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
  }
  const rgb = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (rgb) {
    if (rgb[4] !== undefined && parseFloat(rgb[4]) === 0) return null;
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  return null;
}

/** 6자리 HEX 로 통일. 빌드가 CSS 값을 `#0f8` 처럼 줄여 내보내므로, 뒤에 투명도 두 자리를 붙여 쓰는 곳은 이걸 거친다. */
export function toHex6(input: string): string | null {
  const rgb = parseColor(input);
  return rgb ? `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}` : null;
}

export function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** 배경색 위에서 대비가 더 큰 쪽 글자색. 배경을 읽을 수 없으면 null (호출부가 그대로 둔다). */
export function readableTextOn(background: string): string | null {
  const bg = parseColor(background);
  if (!bg) return null;
  const dark = contrastRatio(bg, parseColor(TEXT_DARK) as Rgb);
  const light = contrastRatio(bg, parseColor(TEXT_LIGHT) as Rgb);
  return dark >= light ? TEXT_DARK : TEXT_LIGHT;
}
