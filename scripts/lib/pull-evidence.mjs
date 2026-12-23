// measure-pull-evidence 집계 로직 (cycle 1878 분리 — 테스트 대상)

// 커밋 메시지 목록 → from-hub 분류 집계 (순수 함수 — 테스트 대상)
export function classifyMessages(messages) {
  const has = (msg, re) => msg.split('\n').some((line) => re.test(line));
  const c = { total: messages.length, fromHub: 0, wiki: 0, issue: 0, memory: 0, cross: 0 };
  for (const m of messages) {
    if (!has(m, /^from-hub:/)) continue;
    c.fromHub += 1;
    if (has(m, /^from-hub: wiki\//)) c.wiki += 1;
    else if (has(m, /^from-hub: issue/)) c.issue += 1;
    else if (has(m, /^from-hub: memory\//)) c.memory += 1;
    else if (has(m, /^from-hub: cross-update-shadow/)) c.cross += 1;
  }
  c.other = c.fromHub - c.wiki - c.issue - c.memory - c.cross;
  return c;
}
