import { describe, it, expect } from "vitest";
// .mjs 단일 원천 — JS file
import { duplicatePool } from "../scripts/lib/archived-links.mjs";
import { findNearDuplicateSlug } from "../scripts/lib/entry-dedup.mjs";
import { findNearestSemantic, SEMANTIC_MIN_SCORE } from "../scripts/lib/semantic-dup.mjs";

const entry = (slug: string, description: string, status = "draft", body = "") => ({
  slug,
  frontmatter: { title: slug, description, status },
  body,
});

describe("duplicatePool — 생성 차단의 비교 대상", () => {
  const entries = [
    entry("a/keep", "남긴 글"),
    entry("a/merged", "도구 사용 패턴 (중복 — a/keep 로 통합, cycle 1761)", "archived"),
    entry("a/retired", "가치가 없어 보관", "archived"),
  ];

  it("활성 글과 통합된 보관 글을 넣고, 통합 표기 없는 보관 글은 뺀다", () => {
    expect(duplicatePool(entries).map((e) => e.slug)).toEqual(["a/keep", "a/merged"]);
  });

  it("통합 표기는 비교 문장에서 지우고 원본 entry 는 바꾸지 않는다", () => {
    expect(duplicatePool(entries)[1].frontmatter.description).toBe("도구 사용 패턴");
    expect(entries[1].frontmatter.description).toContain("로 통합");
  });

  it("통합된 slug 를 그대로 다시 만들면 근사 중복으로 잡힌다", () => {
    const slugs = duplicatePool(entries).map((e) => e.slug);
    expect(findNearDuplicateSlug("a/merged", slugs)?.slug).toBe("a/merged");
  });
});

// 통합하면 남는 글은 새로 쓴 글이라 원래 글들과 말이 다르다. 활성 글만 보면 변주가 통과한다.
describe("통합된 글의 변주", () => {
  const filler = Array.from({ length: 6 }, (_, i) =>
    entry(`b/other-${i}`, `무관한 주제 ${i}`, "draft", `filler${i}alpha filler${i}beta filler${i}gamma`),
  );
  const entries = [
    ...filler,
    entry("a/rewritten", "호출 계약", "draft", "idempotency timeout schema contract"),
    entry("a/merged", "registry dispatcher (중복 — a/rewritten 로 통합)", "archived", "registry selection dispatcher fallback"),
  ];
  const candidate = entry("a/new-variant", "registry dispatcher", "draft", "registry selection dispatcher retry");

  it("활성 글만 비교하면 통과하고, 통합된 글까지 비교하면 막힌다", () => {
    const active = entries.filter((e) => e.frontmatter.status !== "archived");
    expect(findNearestSemantic(candidate, active)!.score).toBeLessThan(SEMANTIC_MIN_SCORE);
    const hit = findNearestSemantic(candidate, duplicatePool(entries))!;
    expect(hit.slug).toBe("a/merged");
    expect(hit.score).toBeGreaterThanOrEqual(SEMANTIC_MIN_SCORE);
  });
});
