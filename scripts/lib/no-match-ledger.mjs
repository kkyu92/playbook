/**
 * search-hits.json 의 noMatch 기록(noMatchQueryCounts / noMatchQueries) 정리.
 *
 * noMatch 기록은 "위키에 빠진 주제" 진단용이다. 같은 질문이 나중에 검색에 걸리면
 * (entry 추가, 검색 방식 변경 등) 더 이상 빠진 주제가 아니므로 기록에서 지운다.
 * 지우지 않으면 이미 해결된 질문이 top 목록을 차지해 진단 신호가 오염된다
 * (cycle 1652 실측: top 4 질문 모두 재검색 시 hit).
 *
 * @param {object} data - search-hits.json 내용 (수정됨)
 * @param {string} query
 * @returns {boolean} 지운 기록이 있었으면 true
 */
export function clearResolvedQuery(data, query) {
  if (!query) return false;
  let cleared = false;
  if (data.noMatchQueryCounts && Object.hasOwn(data.noMatchQueryCounts, query)) {
    delete data.noMatchQueryCounts[query];
    cleared = true;
  }
  if (Array.isArray(data.noMatchQueries)) {
    const before = data.noMatchQueries.length;
    data.noMatchQueries = data.noMatchQueries.filter((item) => item.query !== query);
    if (data.noMatchQueries.length !== before) cleared = true;
  }
  return cleared;
}
