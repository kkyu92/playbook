import { describe, expect, it } from "vitest";
import { computeImbalance, findOutliers, meanVector } from "../lib/category-stats.mjs";

const at = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
const group = (cat, degs) => degs.map((d, i) => ({ slug: `${cat}/${i}`, title: `${cat}${i}`, vector: at(d) }));

describe("findOutliers", () => {
  it("넓게 퍼진 카테고리라도 자기 중심에 더 가까우면 이상치가 아니다", () => {
    // a 의 글끼리 평균 유사도는 낮지만(퍼짐) 모든 글이 b 중심(90도)보다 a 중심(0도)에 가깝다.
    const by = new Map([["a", group("a", [-40, -20, 0, 20, 40])], ["b", group("b", [88, 89, 90, 91, 92])]]);
    expect(findOutliers(by, { minCluster: 3 })).toEqual([]);
  });

  it("같은 분포의 두 카테고리에서 margin 을 넘는 차이가 나지 않는다", () => {
    // 이전 계산은 자기 쪽만 글끼리 평균을 써서 여기서 81건 모두 이상치로 잡았다.
    const degs = Array.from({ length: 81 }, (_, i) => i - 40);
    const by = new Map([["a", group("a", degs)], ["b", group("b", degs)]]);
    expect(findOutliers(by, { minCluster: 3, margin: 0.05 })).toEqual([]);
  });

  it("다른 카테고리에 섞인 글을 찾고 차이가 큰 순서로 준다", () => {
    const by = new Map([["a", group("a", [0, 1, 2, 3, 60, 90])], ["b", group("b", [88, 89, 90, 91])]]);
    const out = findOutliers(by, { minCluster: 3 });
    expect(out.map((o) => o.slug)).toEqual(["a/5", "a/4"]);
    expect(out[0].suggested).toBe("b");
  });

  it("작은 카테고리는 대상에서도 후보에서도 뺀다", () => {
    const by = new Map([["a", group("a", [0, 1, 2, 90])], ["small", group("small", [90])]]);
    expect(findOutliers(by, { minCluster: 3 })).toEqual([]);
  });
});

describe("computeImbalance", () => {
  it("쏠림을 실제로 표시한다 (이전에는 최솟값이 항상 0 이라 켜질 수 없었다)", () => {
    expect(computeImbalance([210, 16, 0], 3)).toEqual({ ratio: 210 / 16, flagged: true, max: 210, min: 16 });
    expect(computeImbalance([20, 10], 3).flagged).toBe(false);
  });

  it("비교할 카테고리가 없으면 비율이 없다", () => {
    expect(computeImbalance([5, 0], 3).ratio).toBeNull();
    expect(computeImbalance([], 3).ratio).toBeNull();
  });
});

it("meanVector 는 단위 벡터", () => {
  expect(Math.hypot(...meanVector([at(0), at(90)]))).toBeCloseTo(1);
});
