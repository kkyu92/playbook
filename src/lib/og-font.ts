// OG 이미지용 Noto Sans KR 700. cycle 1982 실측: Google Fonts 가 이 라우트에 주는 것은 단일 TTF 6.2MB 이고,
// 이전 코드는 요청마다 상한 없이 두 번 fetch 했다 — Google 이 응답하지 않으면 OG 요청이 플랫폼 제한까지 매달려
// 링크 미리보기 크롤러가 먼저 포기한다.
// 상한 4s: 로컬 실측 정상 경로 1.2~2.5s (TTF 다운로드 0.9s) 위에 여유. 넘으면 기본 글꼴로 그린다 (한글은 깨지지만
// 미리보기 자체는 뜬다). 두 fetch 가 한 signal 을 나눠 써서 전체 예산이 4s.
export const OG_FONT_TIMEOUT_MS = 4_000;

const CSS_URL = "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@700&display=swap";

let cached: Promise<ArrayBuffer | undefined> | null = null;

async function fetchFont(): Promise<ArrayBuffer | undefined> {
  try {
    const signal = AbortSignal.timeout(OG_FONT_TIMEOUT_MS);
    const cssRes = await fetch(CSS_URL, { signal });
    if (!cssRes.ok) throw new Error(`Google Fonts CSS ${cssRes.status}`);
    const css = await cssRes.text();
    const url = css.match(/url\(([^)]+)\)/)?.[1];
    if (!url) throw new Error("Google Fonts CSS 에 url() 없음");
    const fontRes = await fetch(url, { signal });
    if (!fontRes.ok) throw new Error(`Font CDN ${fontRes.status}`);
    return await fontRes.arrayBuffer();
  } catch (err) {
    console.warn("[og] Google Fonts fetch failed (system font fallback):", err);
    return undefined;
  }
}

/** 성공한 글꼴은 인스턴스 안에서 재사용한다. 실패는 캐시하지 않아 다음 요청이 다시 시도한다. */
export function loadOgFont(): Promise<ArrayBuffer | undefined> {
  if (!cached) {
    const p = fetchFont();
    cached = p;
    p.then((font) => {
      if (!font && cached === p) cached = null;
    });
  }
  return cached;
}

export function resetOgFontCacheForTest() {
  cached = null;
}
