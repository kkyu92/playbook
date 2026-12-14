// develop-cycle-hub cycle_state 집계 — dashboard-update.mjs 가 사용하는 순수 함수 모음

const outcomeOf = (c) => String(c.execution?.outcome || c.outcome || "");

export function chainDistribution(cycles, lastN) {
  const recent = cycles.slice(-lastN);
  const dist = new Map();
  let retroOnly = 0;
  for (const c of recent) {
    const chain = c.chain_selected || "unknown";
    dist.set(chain, (dist.get(chain) || 0) + 1);
    if (outcomeOf(c).includes("retro-only")) retroOnly += 1;
  }
  return { dist, retroOnly, total: recent.length };
}

export function chainsZeroInLastN(cycles, lastN, chainPool) {
  const used = new Set(cycles.slice(-lastN).map((c) => c.chain_selected));
  return chainPool.filter((c) => !used.has(c));
}

// 산출물이 실제로 남은 사이클 수. zero-touch Push 정책에선 PR 없이 main 에 직접 커밋하므로
// pr_number 만 세면 항상 0 이 된다 (cycle 1692 발견) — commit_hash 도 ship 으로 인정.
// retro-only / fail 사이클의 commit_hash 는 retro 커밋일 수 있어 제외.
export function shipCount(cycles, lastN) {
  return cycles.slice(-lastN).filter((c) => {
    if (c.pr_number) return true;
    const o = outcomeOf(c);
    return Boolean(c.commit_hash) && /success|partial/.test(o) && !o.includes("retro-only");
  }).length;
}

// trigger 2: 직전 lastN 사이클이 모두 같은 chain + outcome=fail 인지
export function consecutiveFail(cycles, lastN = 5) {
  const recent = cycles.slice(-lastN);
  if (recent.length < lastN) return { chain: null, met: false };
  const chain = recent[0].chain_selected;
  const met = recent.every((c) => c.chain_selected === chain && outcomeOf(c).includes("fail"));
  return { chain: met ? chain : null, met };
}
