import fs from "fs";
import path from "path";

// `/ingest` 무인자 자동 스캔이 실제로 찾아야 하는 두 가지 (cycle 1986).
//
// 배경: 2026-05-12 (b3734717) 부터 auto-ingest 가 raw 를 저장하자마자 raw-sources/_archive/ 로 옮기고,
// lesson 저널 초안은 frontmatter raw_source 로 그 raw 를 가리킨다. 그래서 "raw-sources/*.md 중 content 에서
// 참조 0건" 이라는 옛 스캔은 언제나 0건이었다 — 저널 PR 을 머지한 뒤 "머지" → /ingest 를 불러도
// _TODO 초안(80편)이 한 번도 잡히지 않았다.

/** auto-ingest 저널 초안이 아직 보강되지 않았다는 표시 (auto-ingest.yml LESSON 경로가 쓰는 문구) */
export const DRAFT_MARKER = "_TODO: 수동으로 분석 추가";

const RAW_SKIP_VALUES = new Set(["test", "debug"]);

function frontmatterValue(text, key) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return "";
  const m = fm[1].match(new RegExp(`^${key}:[ \\t]*["']?([^"'\\r\\n]*)`, "m"));
  return m ? m[1].trim() : "";
}

/**
 * raw-sources/ 바로 아래(수동 /ingest 가 저장하는 곳)의 raw 중 content 어디에도 파일 이름(확장자 제외)이
 * 나오지 않는 것 (`_archive/<이름>` 으로 나오는 것은 다른 파일이라 참조로 치지 않는다). intent=test/debug, payload_type=incident 는 제외 (weekly-triage 와 같은 기준).
 * contentText = content/ 전체 본문을 이어 붙인 문자열.
 */
export function findUnreferencedRootRaws(rawFiles, contentText) {
  return rawFiles
    .filter(({ name }) => name.endsWith(".md") && !name.startsWith("_"))
    .filter(({ text }) => !RAW_SKIP_VALUES.has(frontmatterValue(text, "intent")) && frontmatterValue(text, "payload_type") !== "incident")
    .map(({ name }) => name)
    // _archive/ 의 같은 이름 raw 를 가리키는 글은 이 파일의 참조가 아니다 (cycle 1987 — 이름만 같은 새 raw 가 처리된 것으로 숨음)
    .filter((name) => !contentText.split(`_archive/${name.slice(0, -3)}`).join("").includes(name.slice(0, -3)));
}

/** 주어진 글 중 auto-ingest 초안 표시가 남은 것 (머지됐지만 분석·교훈이 비어 있는 저널) */
export function findDraftEntries(files) {
  return files.filter(({ text }) => text.includes(DRAFT_MARKER)).map(({ file }) => file);
}

export function readRootRaws(root = process.cwd()) {
  const dir = path.join(root, "raw-sources");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => ({ name: d.name, text: fs.readFileSync(path.join(dir, d.name), "utf-8") }));
}
