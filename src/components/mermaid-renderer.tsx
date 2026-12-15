"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { readableTextOn } from "@/lib/color-contrast";

/** globals.css 의 현재 테마 값을 읽어 Mermaid `base` 테마 변수로 옮긴다. */
function themeVariablesFromCss(isDark: boolean) {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  const bg = v("--bg");
  const surface = v("--surface");
  const surfaceHover = v("--surface-hover");
  const border = v("--border");
  const text = v("--text");
  const muted = v("--muted");
  const accent = v("--accent");
  return {
    darkMode: isDark,
    background: surface,
    primaryColor: surfaceHover,
    primaryTextColor: text,
    primaryBorderColor: muted,
    secondaryColor: bg,
    tertiaryColor: bg,
    lineColor: muted,
    textColor: text,
    titleColor: text,
    mainBkg: surfaceHover,
    nodeBorder: muted,
    clusterBkg: bg,
    clusterBorder: border,
    edgeLabelBackground: surface,
    actorBkg: surfaceHover,
    actorBorder: muted,
    actorTextColor: text,
    signalColor: text,
    signalTextColor: text,
    labelBoxBkgColor: surface,
    labelBoxBorderColor: muted,
    labelTextColor: text,
    loopTextColor: text,
    noteBkgColor: surfaceHover,
    noteTextColor: text,
    noteBorderColor: accent,
    activationBkgColor: surfaceHover,
    activationBorderColor: muted,
    fontFamily: "Pretendard Variable, sans-serif",
    fontSize: "14px",
  };
}

/**
 * 노드·묶음 상자마다 실제 채움색을 읽어 글자색을 맞춘다.
 * 본문 글 규칙(`.prose-custom p`)이 라벨에 테마 글자색을 덮어쓰고, 엔트리가 `style X fill:#f9f` 처럼
 * 채움색만 지정한 경우가 많아 (글자색 지정은 드묾) 테마 변수만으로는 글자가 배경에 묻힌다.
 */
function fixLabelContrast(svg: SVGSVGElement) {
  svg.querySelectorAll<SVGGElement>("g.node, g.cluster").forEach((group) => {
    const shape = group.querySelector<SVGElement>("rect, polygon, circle, ellipse, path");
    if (!shape) return;
    const color = readableTextOn(getComputedStyle(shape).fill);
    if (!color) return;
    group.querySelectorAll<HTMLElement>("foreignObject *").forEach((el) => {
      el.style.color = color;
    });
    group.querySelectorAll<SVGElement>("text, tspan").forEach((el) => {
      el.style.fill = color;
    });
  });
}

/**
 * 페이지 내 모든 .mermaid-block div를 찾아서 mermaid SVG로 렌더링.
 * rehypeMermaid 플러그인이 만든 <div class="mermaid-block"><script type="application/mermaid">chart</script></div>
 * 구조를 감지해 클라이언트에서 mermaid.render() 호출. 테마가 바뀌면 원본(data-chart)으로 다시 그린다.
 */
export function MermaidRenderer() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!resolvedTheme) return; // 테마 확정 전 (첫 마운트) — 확정 후 한 번만 그린다
    let cancelled = false;

    async function renderAll() {
      const blocks = document.querySelectorAll<HTMLElement>(".mermaid-block, .mermaid-rendered");
      if (blocks.length === 0) return;

      const mermaid = (await import("mermaid")).default;
      if (cancelled) return;
      mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        themeVariables: themeVariablesFromCss(resolvedTheme === "dark"),
      });

      for (const block of blocks) {
        const script = block.querySelector('script[type="application/mermaid"]');
        const chart = block.dataset.chart ?? script?.textContent?.trim();
        if (!chart) continue;
        block.dataset.chart = chart;

        try {
          const id = `mermaid-${Math.random().toString(36).slice(2, 8)}`;
          const { svg } = await mermaid.render(id, chart);
          if (cancelled) return;
          block.innerHTML = svg;
          block.classList.remove("mermaid-block");
          block.classList.add("mermaid-rendered");
          block.style.cssText =
            "border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); padding: 1rem; margin: 1rem 0; overflow-x: auto;";
          const svgEl = block.querySelector("svg");
          if (svgEl) {
            svgEl.style.margin = "0 auto"; // Center the SVG
            fixLabelContrast(svgEl);
          }
        } catch (_err) {
          if (cancelled) return;
          block.replaceChildren();
          const box = document.createElement("div");
          box.style.cssText =
            "border:1px solid color-mix(in srgb, var(--error) 30%, transparent); background:color-mix(in srgb, var(--error) 5%, transparent); padding:1rem; border-radius:8px;";
          const title = document.createElement("p");
          title.style.cssText = "font-size:12px; color:var(--error); margin:0 0 8px;";
          title.textContent = "Mermaid 에러";
          const pre = document.createElement("pre");
          pre.style.cssText = "font-size:12px; color:var(--muted); white-space:pre-wrap; margin:0;";
          pre.textContent = chart;
          box.append(title, pre);
          block.append(box);
        }
      }
    }

    renderAll();
    return () => {
      cancelled = true;
    };
  }, [resolvedTheme]);

  return null;
}
