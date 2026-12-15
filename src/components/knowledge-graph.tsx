"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useGraphSearch } from "@/contexts/graph-search-context";
import { CATEGORY_COLORS, categoryColor } from "@/lib/schema";
import { trackEvent } from "@/lib/analytics";
import { toHex6 } from "@/lib/color-contrast";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
});

function calcNodeBaseSize(confidence: number, type?: "roadmap", isDangling?: boolean): number {
  if (type === "roadmap") return 3.5;
  if (isDangling) return 3;
  const raw = 4 + (confidence || 0) * 1.2;
  return Number.isFinite(raw) && raw > 0 ? raw : 4;
}

function isRoadmapLink(link: Record<string, unknown>): boolean {
  const src = link.source;
  const tgt = link.target;
  const srcId = typeof src === "string" ? src : (src as { id?: string })?.id;
  const tgtId = typeof tgt === "string" ? tgt : (tgt as { id?: string })?.id;
  return Boolean((srcId && srcId.startsWith("roadmap/")) || (tgtId && tgtId.startsWith("roadmap/")));
}


/** 캔버스는 CSS 변수를 못 읽으므로 테마가 바뀔 때 globals.css 값을 읽어 둔다. 초기값 = 다크. */
interface GraphPalette {
  bg: string;
  muted: string;
  text: string;
  category: Record<string, string>;
}

const DARK_PALETTE: GraphPalette = { bg: "#0e0f12", muted: "#8a8e96", text: "#e8e9eb", category: CATEGORY_COLORS };

function readPalette(): GraphPalette {
  const cs = getComputedStyle(document.documentElement);
  // toHex6: 빌드가 `#00ff88` 을 `#0f8` 로 줄여 내보낸다 — 아래에서 투명도 두 자리를 붙이므로 6자리로 맞춘다.
  const v = (name: string, fallback: string) => toHex6(cs.getPropertyValue(name)) ?? fallback;
  const category: Record<string, string> = {};
  for (const [slug, hex] of Object.entries(CATEGORY_COLORS)) category[slug] = v(`--cat-${slug}`, hex);
  return {
    bg: v("--bg", DARK_PALETTE.bg),
    muted: v("--muted", DARK_PALETTE.muted),
    text: v("--text", DARK_PALETTE.text),
    category,
  };
}

/** next-themes 가 <html data-theme> 을 바꾸는 순간을 구독한다. 같은 테마 동안에는 같은 객체를 돌려준다. */
let cachedTheme: string | null | undefined;
let cachedPalette: GraphPalette = DARK_PALETTE;

function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function getPaletteSnapshot(): GraphPalette {
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme !== cachedTheme) {
    cachedTheme = theme;
    cachedPalette = readPalette();
  }
  return cachedPalette;
}

const getServerPalette = () => DARK_PALETTE;

interface GraphNode {
  id: string;
  label: string;
  category: string;
  confidence: number;
  description: string;
  type?: "roadmap";
  x?: number;
  y?: number;
}

interface GraphEdge {
  source: string;
  target: string;
}

interface KnowledgeGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function KnowledgeGraph({ nodes, edges }: KnowledgeGraphProps) {
  const router = useRouter();
  const { highlightedNodes, selectNode } = useGraphSearch();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const hoveredNodeRef = useRef<GraphNode | null>(null);
  const highlightedRef = useRef<Set<string>>(new Set());
  const [tooltipNode, setTooltipNode] = useState<GraphNode | null>(null);
  const graphRef = useRef<{ d3ReheatSimulation?: () => void }>(null);
  // 테마 전환 시 색을 다시 읽는다. 노드 그리기는 ref 를 읽고 (콜백 재생성 없이), 배경·링크는 palette 로 다시 그린다.
  const palette = useSyncExternalStore(subscribeTheme, getPaletteSnapshot, getServerPalette);
  const paletteRef = useRef<GraphPalette>(DARK_PALETTE);
  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  // Sync highlights to ref (avoid re-renders in canvas paint)
  useEffect(() => {
    highlightedRef.current = highlightedNodes;
  }, [highlightedNodes]);

  // Register collision force (d3-force is bundled by react-force-graph-2d)
  // Run once after the graph instance mounts.
  useEffect(() => {
    let cancelled = false;
    // Wait for ForceGraph2D ref to be ready
    const timer = setTimeout(() => {
      if (cancelled) return;
      const graph = graphRef.current as
        | { d3Force?: (name: string, force?: unknown) => unknown; d3ReheatSimulation?: () => void }
        | null;
      if (!graph || typeof graph.d3Force !== "function") return;

      import("d3-force")
        .then(({ forceCollide, forceX, forceY }) => {
          if (cancelled) return;
          // Collision: prevent node overlap (radius = max node size + label padding)
          graph.d3Force?.("collide", forceCollide(22).strength(0.9));
          // Centering: gentle pull toward center to keep cluster compact
          graph.d3Force?.("x", forceX(0).strength(0.04));
          graph.d3Force?.("y", forceY(0).strength(0.04));
          graph.d3ReheatSimulation?.();
        })
        .catch((err) => {
          console.warn("[knowledge-graph] d3-force dynamic import failed — default forces only:", err);
        });
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    function updateSize() {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        });
      }
    }
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  // Memoize graph data so ForceGraph doesn't reset on re-renders
  const graphData = useMemo(
    () => ({
      nodes: nodes.map((n) => ({ ...n })),
      links: edges.map((e) => ({ ...e })),
    }),
    [nodes, edges]
  );

  const handleNodeClick = useCallback(
    (node: GraphNode) => {
      if (node.confidence === 0 || node.type === "roadmap") return;
      trackEvent("graph_node_click", { nodeId: node.id, category: node.category });
      selectNode(node.id);
      router.push(`/wiki/${node.id}`);
    },
    [router, selectNode]
  );

  const handleNodeHover = useCallback((node: GraphNode | null) => {
    if (node?.id === hoveredNodeRef.current?.id) return;
    hoveredNodeRef.current = node;
    setTooltipNode(node);
  }, []);

  const nodeCanvasObject = useCallback(
    (node: GraphNode & { x: number; y: number }, ctx: CanvasRenderingContext2D, globalScale: number) => {
      // Guard: force simulation의 초기 tick에서 x/y가 NaN일 수 있음.
      // createRadialGradient는 non-finite 값에 명시적으로 throw하므로 early return 필수.
      // (단순 ctx.arc는 NaN을 조용히 무시하지만 gradient는 아님)
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;

      const pal = paletteRef.current;
      const color = pal.category[node.category] || pal.muted;
      const hovered = hoveredNodeRef.current;
      const isHovered = hovered?.id === node.id;
      const isHighlighted = highlightedRef.current.size > 0 && highlightedRef.current.has(node.id);
      const isDimmed = highlightedRef.current.size > 0 && !isHighlighted && !isHovered;
      const isRoadmap = node.type === "roadmap";
      const isDangling = !isRoadmap && node.confidence === 0;
      const baseSize = calcNodeBaseSize(node.confidence, isRoadmap ? "roadmap" : undefined, isDangling);
      const isActive = isHovered || isHighlighted;
      const size = isActive ? baseSize * 1.5 : baseSize;

      const opacity = isDimmed ? 0.15 : isRoadmap ? 0.55 : 1;

      ctx.globalAlpha = opacity;

      if (!isDangling && !isRoadmap) {
        const grad = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, size + 6);
        grad.addColorStop(0, `${color}${isActive ? "80" : "30"}`);
        grad.addColorStop(1, `${color}00`);
        ctx.beginPath();
        ctx.arc(node.x, node.y, size + 6, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      if (isHighlighted && !isDangling && !isRoadmap) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, size + 4, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
      if (isRoadmap) {
        // Hollow circle with category color (roadmap node)
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
        // Semi-transparent fill
        ctx.fillStyle = `${color}15`;
        ctx.fill();
      } else if (isDangling) {
        ctx.strokeStyle = pal.muted;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }

      const isImportant = !isDangling && !isRoadmap && node.confidence >= 4;
      const showLabel =
        isHovered ||
        isHighlighted ||
        (globalScale >= 4.0 && isRoadmap) ||
        (globalScale >= 3.0 && !isDangling && !isRoadmap) ||
        (globalScale >= 2.0 && isImportant);

      if (showLabel) {
        const fontSize = (isActive ? 13 : 11) / Math.max(globalScale, 1);
        ctx.font = `${isActive ? "bold " : ""}${fontSize * globalScale}px Pretendard Variable, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";

        // 24자 기준: 한국어 한 줄 가독성
        const maxLen = isActive ? 60 : 24;
        const labelText =
          node.label.length > maxLen ? node.label.slice(0, maxLen - 1) + "…" : node.label;

        if (isActive) {
          const metrics = ctx.measureText(labelText);
          const padX = 6;
          const padY = 3;
          ctx.fillStyle = "rgba(10, 10, 15, 0.85)";
          ctx.fillRect(
            node.x - metrics.width / 2 - padX,
            node.y + size + 4,
            metrics.width + padX * 2,
            fontSize * globalScale + padY * 2
          );
        }

        // 활성 라벨은 어두운 알약 배경 위라 흰색 고정. 나머지는 테마 글자색을 투명도로 조절 (바깥 globalAlpha 와 곱해짐).
        if (isActive) {
          ctx.fillStyle = "#ffffff";
        } else {
          ctx.fillStyle = pal.text;
          ctx.globalAlpha = opacity * (isDimmed ? 0.25 : isRoadmap ? 0.4 : 0.75);
        }
        ctx.fillText(labelText, node.x, node.y + size + 6);
      }

      ctx.globalAlpha = 1;
    },
    [] // No dependencies — reads from ref, not state
  );

  const nodePointerAreaPaint = useCallback(
    (node: GraphNode & { x: number; y: number }, color: string, ctx: CanvasRenderingContext2D) => {
      if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) return;
      const confidence = node.confidence ?? 0;
      const size = calcNodeBaseSize(confidence, node.type, node.type !== "roadmap" && confidence === 0);
      ctx.beginPath();
      ctx.arc(node.x, node.y, size + 6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    },
    []
  );

  if (nodes.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <p className="text-2xl text-muted mb-2">아직 엔트리가 없습니다</p>
          <p className="text-sm text-muted">첫 번째 위키 엔트리를 추가해보세요</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full" role="region" aria-label="지식 그래프 — 학습 엔트리 간 연결 관계 시각화">
      <ForceGraph2D
        ref={graphRef as never}
        graphData={graphData}
        width={dimensions.width}
        height={dimensions.height}
        backgroundColor={palette.bg}
        nodeCanvasObject={nodeCanvasObject as never}
        nodePointerAreaPaint={nodePointerAreaPaint as never}
        linkColor={((link: Record<string, unknown>) =>
          `${palette.muted}${isRoadmapLink(link) ? "40" : "80"}`
        ) as never}
        linkLineDash={((link: Record<string, unknown>) =>
          isRoadmapLink(link) ? [4, 4] : null
        ) as never}
        linkWidth={0.8}
        // @ts-expect-error -- linkDistance not in types but works at runtime
        linkDistance={50}
        d3Force="charge"
        d3ForceStrength={-300}
        onNodeClick={handleNodeClick as never}
        onNodeHover={handleNodeHover as never}
        cooldownTicks={150}
        d3AlphaDecay={0.015}
        d3VelocityDecay={0.35}
        warmupTicks={50}
        minZoom={0.3}
        maxZoom={6}
      />

      {/* Hover tooltip */}
      {tooltipNode && (tooltipNode.confidence > 0 || tooltipNode.type === "roadmap") && (
        <div className="pointer-events-none absolute bottom-6 left-6 max-w-xs rounded-[var(--radius-md)] border border-border bg-surface/95 p-4 backdrop-blur-sm">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                background: categoryColor(tooltipNode.category) || "var(--muted)",
              }}
            />
            <span className="text-xs text-muted font-code">
              {tooltipNode.category}
            </span>
          </div>
          <p className="font-display text-sm font-bold">{tooltipNode.label}</p>
          <p className="text-xs text-muted mt-1">{tooltipNode.description}</p>
        </div>
      )}
    </div>
  );
}
