import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { CATEGORY_COLORS, CATEGORY_LABELS } from "@/lib/schema";

export const runtime = "edge";

// OG 이미지는 CSS 변수를 못 읽는다 — globals.css 다크 팔레트 값을 그대로 옮겨 둔다 (DESIGN.md §3a).
const PALETTE = { bg: "#0e0f12", text: "#e8e9eb", muted: "#8a8e96", accent: "#d4a04a" };

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title") || "Playbook Hub";
  const category = searchParams.get("category") || "";
  const accentColor = CATEGORY_COLORS[category] || PALETTE.accent;
  const categoryLabel = CATEGORY_LABELS[category] || "";

  let font: ArrayBuffer | undefined;
  try {
    const fontRes = await fetch(
      "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&display=swap"
    );
    const css = await fontRes.text();
    const fontUrlMatch = css.match(/url\(([^)]+)\)/);
    if (fontUrlMatch) {
      const fontDataRes = await fetch(fontUrlMatch[1]);
      if (!fontDataRes.ok) throw new Error(`Font CDN ${fontDataRes.status}`);
      font = await fontDataRes.arrayBuffer();
    }
  } catch (err) {
    console.warn(
      "[og] Google Fonts fetch failed (system font fallback):",
      err,
    );
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "60px",
          background: PALETTE.bg,
          fontFamily: font ? "Noto Sans KR" : "sans-serif",
        }}
      >
        {/* Accent bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "8px",
            height: "100%",
            background: accentColor,
          }}
        />

        {/* Top: Category badge */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {categoryLabel && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 16px",
                borderRadius: "20px",
                background: `${accentColor}20`,
                color: accentColor,
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  background: accentColor,
                }}
              />
              {categoryLabel}
            </div>
          )}
        </div>

        {/* Center: Title */}
        <div
          style={{
            fontSize: title.length > 30 ? "42px" : "52px",
            fontWeight: 700,
            color: PALETTE.text,
            lineHeight: 1.3,
            maxWidth: "900px",
          }}
        >
          {title}
        </div>

        {/* Bottom: Site name */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ color: PALETTE.muted, fontSize: "22px", fontWeight: 700 }}>
            Playbook Hub
          </div>
          <div style={{ color: PALETTE.muted, fontSize: "18px" }}>
            playbook-virid-xi.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      ...(font
        ? {
            fonts: [
              {
                name: "Noto Sans KR",
                data: font,
                weight: 700 as const,
                style: "normal" as const,
              },
            ],
          }
        : {}),
    }
  );
}
