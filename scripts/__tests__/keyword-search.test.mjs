/**
 * scripts/lib/keyword-search.mjs — 임베딩 불가 환경의 BM25 fallback.
 */
import { describe, it, expect } from "vitest";
import { tokenize, keywordSearch, stemEn } from "../lib/keyword-search.mjs";

const chunk = (slug, title, h2, text) => ({ slug, title, h2_title: h2, chunk_text: text, source: "entry" });

describe("tokenize", () => {
  it("한글은 음절 bigram — 조사 붙은 어형도 같은 term 공유", () => {
    const a = tokenize("드리프트");
    const b = tokenize("드리프트를");
    expect(a).toEqual(["드리", "리프", "프트"]);
    for (const t of a) expect(b).toContain(t);
  });

  it("영문은 소문자 단어, 1자·불용어 제외", () => {
    expect(tokenize("How the Mermaid a CI")).toEqual(["mermaid", "ci"]);
  });

  it("한글·영문 혼합 단어 분리", () => {
    expect(tokenize("mdx렌더")).toEqual(["mdx", "렌더"]);
  });
});

describe("keywordSearch", () => {
  const chunks = [
    chunk("a/drift", "드리프트 감지 방법론", "감지 프로토콜", "세션 시작 시 git log 로 메모리 드리프트를 감지한다."),
    chunk("b/mermaid", "Mermaid 에러", "원인", "노드 라벨 괄호 때문에 mermaid 파서 에러."),
    chunk("c/cooking", "요리", "재료", "양파와 마늘을 볶는다."),
  ];

  it("관련 청크가 1위", () => {
    const { results } = keywordSearch("드리프트 감지 프로토콜", chunks, { topK: 3 });
    expect(results[0].slug).toBe("a/drift");
  });

  it("coverage 미달이면 no match (관련 없는 쿼리)", () => {
    const { results, best } = keywordSearch("양자역학 블랙홀 증발 이론", chunks);
    expect(results).toHaveLength(0);
    if (best) expect(best.coverage).toBeLessThan(0.5);
  });

  it("topK 제한", () => {
    const { results } = keywordSearch("에러 감지", chunks, { topK: 1, minCoverage: 0 });
    expect(results).toHaveLength(1);
  });

  it("한글 단어는 꼬리 bigram 만 겹치면 안 맞은 것 (스위프트 ↔ 프롬프트)", () => {
    const cs = [
      chunk("p/prompt", "프롬프트 설계", "애니메이션", "프롬프트 애니메이션 예시"),
      chunk("z/other", "기타", "기타", "관계 없는 본문"),
    ];
    const { results } = keywordSearch("스위프트 애니메이션", cs, { minCoverage: 0.6 });
    expect(results).toHaveLength(0);
  });

  it("맞은 bigram 은 붙어 있어야 함 — 다른 단어 조각 (트레이드오프 의 오프·이드) 으로 오프사이드 불일치", () => {
    const chunks = [
      { slug: "a", title: "설계", h2_title: "트레이드오프", chunk_text: "트레이드오프 규칙을 설명한다" },
    ];
    // 오프사이드 가 맞으면 4단어 중 3단어 → coverage ≥ 0.5 로 오탐
    expect(keywordSearch("축구 오프사이드 규칙 설명", chunks).results).toHaveLength(0);
    // 진짜 이어진 단어는 그대로 맞음
    const ok = [{ slug: "b", title: "축구", h2_title: "규칙", chunk_text: "오프사이드 규칙 설명" }];
    expect(keywordSearch("축구 오프사이드 규칙 설명", ok).results).toHaveLength(1);
  });

  it("조사·어미 꼬리는 빠져도 맞은 것 (제한과 / 누락되는)", () => {
    const cs = [chunk("d/deploy", "배포 제한", "누락", "배포 제한 때문에 크론 누락 발생")];
    const { results } = keywordSearch("배포 제한과 크론이 누락되는", cs);
    expect(results[0]?.slug).toBe("d/deploy");
    expect(results[0].coverage).toBe(1);
  });

  it("긴 한글 단어 하나가 coverage 를 혼자 채우지 않음 (단어 단위)", () => {
    const cs = [chunk("a/anim", "애니메이션 가이드", "개요", "애니메이션 원리")];
    const { best } = keywordSearch("애니메이션 쿠버네티스 헬름", cs, { minCoverage: 0 });
    expect(best.coverage).toBeLessThan(0.5);
  });

  it("한 글자 한글 단어는 그 음절로 시작하는 문서 단어에 매치 (웹 ↔ 웹훅/웹에서)", () => {
    const cs = [
      chunk("w/hook", "웹훅 재시도", "개요", "웹에서 들어온 이벤트를 재시도한다."),
      chunk("z/other", "기타", "기타", "관계 없는 본문"),
    ];
    const { results } = keywordSearch("웹 재시도", cs);
    expect(results[0]?.slug).toBe("w/hook");
    expect(results[0].coverage).toBe(1);
  });

  it("코드 펜스 언어 태그 (```mermaid) 는 본문 term 이 아님 — 다이어그램 내용은 유지", () => {
    const fenced = chunk("f/fence", "배포 흐름", "흐름", "```mermaid\ngraph TD\n  A[배포] --> B[검증]\n```");
    const { results } = keywordSearch("mermaid", [fenced], { minCoverage: 0 });
    expect(results).toHaveLength(0);
    expect(keywordSearch("배포 검증", [fenced]).results[0]?.slug).toBe("f/fence");
  });

  it("빈 쿼리 / 빈 코퍼스", () => {
    expect(keywordSearch("", chunks).results).toEqual([]);
    expect(keywordSearch("드리프트", []).results).toEqual([]);
  });

  it("best = coverage 가 가장 높은 청크 — BM25 1등이 한 단어 반복뿐이어도 noMatch 기록이 낮아지지 않는다 (cycle 1867)", () => {
    const filler = Array.from({ length: 8 }, (_, i) => chunk(`f/${i}`, "잡담", "x", `oauth 토큰 이야기 ${i}`));
    const cs = [
      chunk("a/rep", "kubernetes", "kubernetes", "kubernetes kubernetes kubernetes kubernetes"),
      chunk("b/wide", "배포", "정리", "kubernetes 한 번, helm 차트와 oauth 토큰 설명 " + "기타 문장 ".repeat(30)),
      ...filler,
    ];
    const { results, best } = keywordSearch("kubernetes helm oauth argo", cs, { topK: 10, minCoverage: 0 });
    expect(results[0].slug).toBe("a/rep"); // BM25 1등
    const wide = results.find((r) => r.slug === "b/wide");
    expect(wide.coverage).toBeGreaterThan(results[0].coverage);
    expect(best.coverage).toBe(wide.coverage);
  });
});

describe("keywordSearch — 파일명도 제목 신호 (cycle 1899)", () => {
  it("한국어 제목 글을 파일명의 영문 주제어로 찾는다", () => {
    const chunks = [
      chunk("solutions/ci/2026-05-02-notify-workers-heredoc-eof-gap", "알림 워크플로 종료 표식 누락", "문제", "본문에 해당 단어가 없다."),
      chunk("b/other", "다른 글", "원인", "전혀 무관한 내용."),
    ];
    const { results } = keywordSearch("heredoc eof", chunks, { minCoverage: 0.6 });
    expect(results.map((r) => r.slug)).toEqual(["solutions/ci/2026-05-02-notify-workers-heredoc-eof-gap"]);
  });

  it("파일명 앞 날짜는 term 이 아니다", () => {
    const chunks = [chunk("solutions/ci/2026-05-02-gap", "제목", "문제", "본문")];
    expect(keywordSearch("2026", chunks, { minCoverage: 0 }).results).toEqual([]);
  });
});

describe("stemEn — 영문 어형 정규화 (cycle 2003)", () => {
  it("복수형·-ing·-ed 가 원형과 같은 stem", () => {
    const same = [
      ["heredoc", "heredocs"],
      ["error", "errors"],
      ["render", "rendering", "rendered"],
      ["rotate", "rotated", "rotating"],
      ["skip", "skipped", "skipping"],
      ["cache", "caching", "cached", "caches"],
      ["embed", "embedding", "embeddings", "embedded"],
      ["box", "boxes"],
      ["policy", "policies"],
    ];
    for (const group of same) {
      const stems = new Set(group.map(stemEn));
      expect([...stems], group.join("/")).toHaveLength(1);
    }
  });

  it("ss·us·is 끝·짧은 단어·숫자 섞인 조각·원형이 ed 로 끝나는 단어는 그대로", () => {
    for (const w of ["class", "status", "analysis", "gas", "v4", "need", "speed", "wine"]) expect(stemEn(w)).toBe(w);
  });
});

describe("keywordSearch — 영문 어형이 달라도 맞는다 (cycle 2003)", () => {
  const chunks = [
    chunk("solutions/ci/2026-05-01-notify-workers-heredoc-eof-gap", "notify-workers heredoc EOF 누락", "증상", "heredoc 이 닫히지 않음"),
    chunk("entries/x/other", "무관한 글", "섹션", "파스타 레시피"),
  ];

  it("쿼리 복수형 ↔ 문서 단수형", () => {
    const { results } = keywordSearch("heredocs EOF", chunks, { topK: 3 });
    expect(results[0]?.slug).toContain("heredoc-eof-gap");
  });

  it("4글자 이하 e 단어는 접지 않아 wine 이 win 과 섞이지 않는다", () => {
    const c = [chunk("entries/x/win", "win rate", "섹션", "win win wins")];
    expect(keywordSearch("wine", c, { minCoverage: 0 }).results).toEqual([]);
  });
});

describe("keywordSearch — 밑줄 표기도 단어 구분 (cycle 2004)", () => {
  const chunks = [
    chunk("entries/x/se", "skill-evolution 자동 발화", "섹션", "plan n processed 기록"),
    chunk("entries/x/other", "무관한 글", "섹션", "파스타 레시피"),
  ];

  it("밑줄 쿼리 ↔ 하이픈·공백 문서", () => {
    expect(keywordSearch("skill_evolution", chunks).results[0]?.slug).toBe("entries/x/se");
    expect(keywordSearch("plan_n_processed", chunks).results[0]?.slug).toBe("entries/x/se");
  });

  it("밑줄 문서 ↔ 하이픈 쿼리", () => {
    const c = [chunk("entries/x/cfg", "설정", "섹션", "MAX_TOKENS 를 넘으면 잘림"), chunks[1]];
    expect(keywordSearch("max-tokens", c).results[0]?.slug).toBe("entries/x/cfg");
  });

  it("tokenize 가 밑줄에서 끊는다", () => {
    expect(tokenize("raw_source")).toEqual(["raw", "sourc"]);
  });
});
