// 본문의 "2026년 현재," 류 연도 고정 상투어를 연도 없는 표현으로 바꾼다.
//
// cycle 1648 curate: 생성 프롬프트가 "${CURRENT_YEAR}년 기준 최신 동향 반영" 이라고 지시해
// 본문 도입부마다 "2026년 현재," 가 박힘 (138곳, 최근 2주 신규 엔트리 12.5%). 해가 바뀌면
// 엔트리가 일제히 낡아 보인다 — 작성 시점은 frontmatter date 가 이미 기록한다.
// cycle 1646 이 소제목·description 의 연도는 정리했지만 본문 문장은 남겨 재발 경로가 열려 있었음.
//
// 결정적 치환이라 재생성 비용 없음. 코드 블록·인라인 코드는 건드리지 않는다.
// "현재까지" 처럼 다른 말과 붙은 경우는 의미가 달라 치환하지 않는다.

const RULES = [
  [/20\d{2}년 현재에는\s+/g, "최근에는 "],
  [/20\d{2}년 현재에도\s+/g, "지금도 "],
  [/20\d{2}년 현재의\s+/g, "최근의 "],
  [/20\d{2}년 현재(?:,\s*|\s+)/g, "최근 "],
];

import { mapProse } from "./md-fences.mjs";

const INLINE_CODE_RE = /(`[^`\n]*`)/;

/**
 * @param {string} text — 마크다운 본문 (frontmatter 제외)
 * @returns {{ fixed: string, count: number }}
 */
export function stripYearAnchorCliche(text) {
  let count = 0;
  const fixed = mapProse(text, (prose) => {
    const parts = prose.split(INLINE_CODE_RE);
    for (let i = 0; i < parts.length; i += 2) {
      for (const [re, rep] of RULES) {
        parts[i] = parts[i].replace(re, () => {
          count++;
          return rep;
        });
      }
    }
    return parts.join("");
  });
  return { fixed, count };
}
