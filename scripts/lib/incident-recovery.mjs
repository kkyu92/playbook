// 워커에서 온 실패 이슈가 복구됐는지 판정 — close-recovered-incidents.mjs 가 사용.

import { FAILED } from "./failing-workflows.mjs";

/**
 * 이슈 본문에서 무엇을 확인할지 뽑는다. 원본(~~~ 아래)에는 다른 링크가 섞이므로 auto-ingest 가 쓴 머리말만 본다.
 * @returns {{kind: "run", repo: string, runId: string} | {kind: "deploy", repo: string} | null}
 */
export function parseTarget(body) {
  const head = (body ?? "").split("## 원본")[0];
  const repo = head.match(/\*\*Source:\*\*\s*`([\w.-]+\/[\w.-]+)`/)?.[1];
  if (!repo) return null;
  const run = head.match(/\*\*Run URL:\*\*\s*https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)/);
  if (run) return { kind: "run", repo: run[1], runId: run[2] };
  if (/\*\*Fingerprint:\*\*\s*`vercel-deploy-/.test(head)) return { kind: "deploy", repo };
  return null;
}

/**
 * 이슈가 생긴 뒤 성공했고, 최근 graceDays 동안 실패가 없으면 복구.
 * 최신 성공만 보면 성공과 실패를 오가는 작업을 닫자마자 같은 이슈가 다시 열린다.
 *
 * @param {{conclusion: string, at: string}[]} runs 순서 무관. skipped·cancelled 는 판정에서 제외
 */
export function judgeRecovery(runs, issueCreatedAt, now, graceDays) {
  const windowStart = now - graceDays * 86_400_000;
  if (Date.parse(issueCreatedAt) > windowStart) return { recovered: false, reason: `생긴 지 ${graceDays}일 안 됨` };

  const decided = runs
    .filter((r) => r.conclusion === "success" || FAILED.has(r.conclusion))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const latest = decided[0];
  if (!latest) return { recovered: false, reason: "성공·실패로 끝난 실행이 없음" };
  if (latest.conclusion !== "success") return { recovered: false, reason: `아직 실패 중 (${latest.at})` };
  if (Date.parse(latest.at) < Date.parse(issueCreatedAt)) return { recovered: false, reason: "이슈가 생긴 뒤 성공한 실행이 없음" };

  const failed = decided.find((r) => FAILED.has(r.conclusion));
  if (failed && Date.parse(failed.at) > windowStart) {
    return { recovered: false, reason: `${graceDays}일 안에 실패가 있었음 (${failed.at})` };
  }
  return { recovered: true, reason: `${latest.at} 실행 성공, 최근 ${graceDays}일 실패 없음`, url: latest.url };
}
