import { describe, it, expect } from "vitest";
import { SERIES_LABELS, frontmatterSchema } from "../src/lib/schema";
import { SERIES_KEYS } from "../scripts/lib/frontmatter-lists.mjs";

// cycle 1956: lint·manifest 의 series 검사(scripts) 와 사이드바 라벨(schema.ts) 이 같은 목록을 봐야 한다.
describe("SERIES sync — schema.ts SERIES_LABELS ↔ scripts/lib/frontmatter-lists.mjs SERIES_KEYS", () => {
  it("키 목록 일치", () => {
    expect([...SERIES_KEYS].sort()).toEqual(Object.keys(SERIES_LABELS).sort());
  });
});

describe("frontmatterSchema series (admin 편집 경로)", () => {
  it("prototype 이름·미등록 이름은 거부", () => {
    for (const series of ["constructor", "__proto__", "harness-journal"]) {
      expect(frontmatterSchema.shape.series.safeParse(series).success).toBe(false);
    }
    expect(frontmatterSchema.shape.series.safeParse("playbook-journal").success).toBe(true);
    expect(frontmatterSchema.shape.series.safeParse(undefined).success).toBe(true);
  });
});
