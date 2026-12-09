import { describe, it, expect } from "vitest";
import {
  stripScoutPrefix,
  titleSimilarity,
  normalizeOpenIssues,
  resolveDuplicate,
  formatBacklogForPrompt,
  LEXICAL_DUP_THRESHOLD,
} from "../lib/scout-dedup.mjs";

const open = normalizeOpenIssues([
  { number: 5992, title: "🔭 [Scout/blog-autopilot] Self-hosted runner 및 OAuth 토큰 노출 여부 점검", labels: [{ name: "scout-idea" }, { name: "worker/blog-autopilot" }] },
  { number: 5835, title: "🔭 [Scout/moneyballscore] moneyballscore의 PII 스크러빙 및 데이터 보호 절차 재점검 및 강화", labels: [{ name: "scout-idea" }, { name: "worker/moneyballscore" }] },
  { number: 1, title: "라벨 없는 이슈", labels: [{ name: "scout-idea" }] },
]);

describe("scout-dedup", () => {
  it("prefix 제거", () => {
    expect(stripScoutPrefix("🔭 [Scout/blog-autopilot] 제목")).toBe("제목");
  });

  it("worker 라벨 없는 이슈는 제외", () => {
    expect(open.map((i) => i.number)).toEqual([5992, 5835]);
    expect(open[0].worker).toBe("blog-autopilot");
  });

  it("실측 중복 쌍 (#6023 vs #5992) 은 임계값 이상", () => {
    const s = titleSimilarity("Self-hosted runner 및 OAuth 토큰 관리 보안 강화", "Self-hosted runner 및 OAuth 토큰 노출 여부 점검");
    expect(s).toBeGreaterThanOrEqual(LEXICAL_DUP_THRESHOLD);
  });

  it("같은 테마 다른 액션 (실측 0.50) 은 lexical 로 안 잡음", () => {
    const s = titleSimilarity("Self-hosted runner 및 OAuth 토큰 관리 보안 강화", "self-hosted runner 권한 최소화 및 보안 강화");
    expect(s).toBeLessThan(LEXICAL_DUP_THRESHOLD);
  });

  it("LLM duplicate_of 가 같은 워커 open 이슈면 채택", () => {
    const r = resolveDuplicate({ project_id: "blog-autopilot", action_title: "셀프 호스팅 러너 권한 점검", duplicate_of: 5992 }, open);
    expect(r).toEqual({ number: 5992, via: "llm" });
  });

  it("LLM duplicate_of 가 다른 워커 번호/환각이면 무시", () => {
    expect(resolveDuplicate({ project_id: "blog-autopilot", action_title: "완전히 새로운 주제", duplicate_of: 5835 }, open)).toBeNull();
    expect(resolveDuplicate({ project_id: "blog-autopilot", action_title: "완전히 새로운 주제", duplicate_of: 99999 }, open)).toBeNull();
  });

  it("duplicate_of=0 이어도 lexical 근접 제목은 잡음", () => {
    const r = resolveDuplicate({ project_id: "blog-autopilot", action_title: "Self-hosted runner 및 OAuth 토큰 관리 보안 강화", duplicate_of: 0 }, open);
    expect(r?.number).toBe(5992);
    expect(r?.via).toBe("lexical");
  });

  it("같은 워커 open 이슈 없으면 null", () => {
    expect(resolveDuplicate({ project_id: "playbook", action_title: "x", duplicate_of: 5992 }, open)).toBeNull();
  });

  it("프롬프트 백로그 포맷 — 워커별 그룹", () => {
    const txt = formatBacklogForPrompt(open);
    expect(txt).toContain("### blog-autopilot");
    expect(txt).toContain("- #5992 Self-hosted runner");
    expect(formatBacklogForPrompt([])).toBe("(없음)");
  });
});
