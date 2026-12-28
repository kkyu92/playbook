/**
 * Vercel Analytics 커스텀 이벤트 wrapper.
 *
 * 이벤트 이름과 속성은 아래 `AnalyticsEvents` 타입이 원본이다. 새 이벤트는 여기에 한 줄 추가하면
 * 호출부의 오타·속성 누락을 tsc 가 잡는다.
 * 이전에는 주석 목록이 원본이었는데, 호출하는 곳이 없는 이벤트 2개(entry_view, category_expand)와
 * 실제와 다른 속성(quiz_answer 의 questionIndex·correct)이 적혀 있었다 (cycle 1983).
 *
 * 커스텀 이벤트는 Vercel 요금제에 따라 기록되지 않을 수 있다 — 대시보드에 안 보이면 요금제부터 확인.
 * (cycle 1983 에 문서로 확인하려 했으나 회사망에서 vercel.com 이 막혀 확인 못 함)
 */

import { track } from "@vercel/analytics";

export interface AnalyticsEvents {
  /** 검색 결과 클릭 */
  search_select: { query: string; slug: string; category: string };
  /** 퀴즈 제출 */
  quiz_answer: { slug: string; score: number; total: number; percent: number };
  /** 지식 그래프 노드 클릭 */
  graph_node_click: { nodeId: string; category: string };
  /** 다크/라이트 테마 전환 */
  theme_toggle: { theme: string };
}

export function trackEvent<K extends keyof AnalyticsEvents>(name: K, properties: AnalyticsEvents[K]) {
  track(name, properties);
}
