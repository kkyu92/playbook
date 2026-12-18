// 카테고리 이상치·쏠림 계산 — category-rebalance.mjs 가 사용.

export function cosine(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

function normalize(v) {
  const norm = Math.sqrt(cosine(v, v)) || 1;
  return v.map((x) => x / norm);
}

function sumVectors(vectors) {
  const out = new Array(vectors[0].length).fill(0);
  for (const v of vectors) for (let i = 0; i < out.length; i++) out[i] += v[i];
  return out;
}

export function meanVector(vectors) {
  return normalize(sumVectors(vectors));
}

/**
 * 모든 벡터가 공유하는 평균 성분을 빼고 다시 단위 벡터로 만든다.
 *
 * 문장 임베딩은 주제와 무관한 공통 방향을 크게 공유한다 (이 위키 실측: 평균 벡터 노름 0.956).
 * 그대로 재면 카테고리 중심끼리 유사도가 0.98~0.996 에 몰리고, 응집도도 모든 카테고리가 0.90~0.95 라
 * 월간 리포트 숫자로 아무것도 판단할 수 없었다 (cycle 1788). sharedNorm 은 그 공통 성분의 크기.
 */
export function centerVectors(vectors) {
  if (vectors.length === 0) return { vectors: [], sharedNorm: 0 };
  const mean = sumVectors(vectors).map((x) => x / vectors.length);
  return {
    vectors: vectors.map((v) => normalize(v.map((x, i) => x - mean[i]))),
    sharedNorm: Math.sqrt(cosine(mean, mean)),
  };
}

/**
 * 자기 카테고리 중심보다 다른 카테고리 중심에 더 가까운 글을 차이가 큰 순서로 반환.
 *
 * 양쪽 모두 "중심과의 유사도" 로 잰다. 이전에는 자기 쪽만 "글끼리 유사도의 평균" 이었는데,
 * 이 값은 같은 데이터에서도 중심과의 유사도보다 항상 낮아 다른 카테고리가 유리했다 (cycle 1755).
 * 자기 중심에서는 그 글을 뺀다 — 넣으면 작은 카테고리일수록 자기 쪽이 유리해진다.
 */
export function findOutliers(byCategory, { minCluster, margin = 0 }) {
  const eligible = [...byCategory].filter(([, members]) => members.length >= minCluster);
  const sums = new Map(eligible.map(([cat, members]) => [cat, sumVectors(members.map((m) => m.vector))]));
  const centers = new Map([...sums].map(([cat, sum]) => [cat, normalize(sum)]));

  const outliers = [];
  for (const [cat, members] of eligible) {
    for (const e of members) {
      const ownCenter = normalize(sums.get(cat).map((x, i) => x - e.vector[i]));
      const ownSim = cosine(e.vector, ownCenter);

      let suggested = null;
      let suggestedSim = -Infinity;
      for (const [other, center] of centers) {
        if (other === cat) continue;
        const sim = cosine(e.vector, center);
        if (sim > suggestedSim) {
          suggestedSim = sim;
          suggested = other;
        }
      }
      const delta = suggestedSim - ownSim;
      if (suggested && delta > margin) {
        outliers.push({
          slug: e.slug,
          title: e.title,
          current: cat,
          suggested,
          ownSim: +ownSim.toFixed(4),
          suggestedSim: +suggestedSim.toFixed(4),
          delta: +delta.toFixed(4),
        });
      }
    }
  }
  return outliers.sort((a, b) => b.delta - a.delta);
}

/** 글이 있는 카테고리 중 최대/최소 비율. 비교할 카테고리가 2개 미만이면 ratio=null. */
export function computeImbalance(counts, threshold) {
  const present = counts.filter((c) => c > 0);
  if (present.length < 2) return { ratio: null, flagged: false, max: present[0] ?? 0, min: present[0] ?? 0 };
  const max = Math.max(...present);
  const min = Math.min(...present);
  return { ratio: max / min, flagged: max / min >= threshold, max, min };
}
