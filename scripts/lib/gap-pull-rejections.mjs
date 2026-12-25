/**
 * gap-pull 이 본문 중복으로 버린 주제를 실행 사이에 기억한다 (cycle 1919).
 *
 * 배경: cycle 1908 의 대체 주제 프롬프트는 "같은 실행에서" 버려진 주제만 보여준다. 다음 날 실행은
 * 기억이 없어 같은 주제를 다시 고른다. 실측 (daily-ingest-geeknews 최근 20회, 12-06~12-24):
 * 본문 중복 skip 8건 중 6건이 이미 한 번 버려진 주제의 반복 — Web Worker 소형 LLM 변주 4건이 모두
 * offline-first-pwa-webassembly-small-llm 에, React 스트리밍 UI 2건이 react-server-components-streaming-llm-ui-rendering 에 걸렸다.
 * 기존 글 제목에는 겹치는 하위 주제(Web Worker)가 드러나지 않아 제목 목록만으로는 피할 수 없다.
 *
 * 보존 기준: 기간 상한 없이 "막은 글이 아직 있는 동안" 유효하다. 그 글이 지워지면 같은 주제가 다시
 * 빈칸이 되므로 기록도 버린다. 개수 상한(MAX_KEPT)은 프롬프트 길이 안전판일 뿐 — 한 줄 ~120자.
 */
import fs from "node:fs";

export const MAX_KEPT = 40;

/** @returns {{date: string, topicText: string, duplicateOf: string}[]} */
export function loadRejections(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));
    return Array.isArray(data?.rejected)
      ? data.rejected.filter((r) => typeof r?.topicText === "string" && typeof r?.duplicateOf === "string")
      : [];
  } catch {
    return [];
  }
}

/** 막은 글이 사라진 기록은 버린다. existingSlugs = 보관 글 포함 현재 존재하는 slug 집합. */
export function pruneRejections(rejected, existingSlugs) {
  return rejected.filter((r) => existingSlugs.has(r.duplicateOf));
}

/** 새 skip 을 앞에 붙인다 (최신순). 같은 주제 문장은 한 번만, 최대 maxKept 건. */
export function mergeRejections(past, skipped, date, maxKept = MAX_KEPT) {
  const fresh = skipped.map((s) => ({ date, topicText: s.topicText, duplicateOf: s.duplicateOf }));
  const seen = new Set();
  const out = [];
  for (const r of [...fresh, ...past]) {
    if (seen.has(r.topicText)) continue;
    seen.add(r.topicText);
    out.push(r);
  }
  return out.slice(0, maxKept);
}

export function saveRejections(file, rejected) {
  const body = {
    _comment: "gap-pull 이 본문 중복으로 버린 주제 — 다음 실행의 주제 추천 프롬프트에 넣어 같은 주제 재추천을 막는다 (generate-lesson.mjs auto, cycle 1919). 막은 글(duplicateOf)이 사라지면 자동 제거.",
    rejected,
  };
  fs.writeFileSync(file, JSON.stringify(body, null, 2) + "\n");
}
