/**
 * quiz 필드명 자동 교정: options → choices (다른 세션 AI 생성물 호환).
 *
 * cycle 1993: 이전 교정은 `quiz:` 가 파일 어디에든 있으면 파일 전체의 `^    options:` 줄을 바꿨다.
 * 본문 yaml 예제(GitHub Actions `services.db.options:` 등)가 `choices:` 로 조용히 바뀌었고,
 * 들여쓰기가 4칸이 아닌 quiz(`- question` 이 0칸 또는 4칸)는 교정되지 않았다.
 * 이제 frontmatter 안 top-level `quiz:` 목록에서, 각 항목의 키 열에 있는 `options:` 만 바꾼다.
 */

const FM = /^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/;
const OPTIONS_AT = /^options:(?=[ \t\r]|$)/;

export function fixQuizOptionsKey(raw) {
  const m = raw.match(FM);
  if (!m) return raw;
  const lines = m[2].split("\n");
  let inQuiz = false;
  let keyCol = -1;
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^quiz:[ \t\r]*$/.test(line)) {
      inQuiz = true;
      keyCol = -1;
      continue;
    }
    if (!inQuiz) continue;
    if (/^[^\s#-]/.test(line)) {
      inQuiz = false; // 다음 top-level 키
      continue;
    }
    const item = line.match(/^(\s*)-([ \t]+)/);
    if (item) {
      keyCol = item[1].length + 1 + item[2].length;
    } else if (line.length - line.trimStart().length !== keyCol) {
      continue; // 항목 키 열이 아닌 줄 (블록 스칼라 내용, 더 깊은 중첩)
    }
    if (keyCol < 0) continue;
    const rest = line.slice(keyCol);
    if (OPTIONS_AT.test(rest)) {
      lines[i] = line.slice(0, keyCol) + "choices:" + rest.slice("options:".length);
      changed = true;
    }
  }
  if (!changed) return raw;
  return m[1] + lines.join("\n") + m[3] + raw.slice(m[0].length);
}
