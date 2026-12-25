/**
 * 마크다운 본문을 [본문, 코드 블록, 본문, ...] 조각으로 나눈다 (홀수 번째가 코드 블록).
 *
 * 배경 (cycle 1928·1929): 여러 lib 가 코드 블록을 /```[\s\S]*?```/ 정규식 한 줄로 걸러
 * `~~~` 펜스를 본문으로 취급했다 — slug-mentions 는 코드 안 언급을 링크로, body-links 는
 * 코드 안 예시 링크를 "깨진 링크" 로 잡고 --fix-body-links 가 코드 내용을 바꿔 썼다.
 *
 * 펜스 규칙 (CommonMark): 줄 앞 공백 뒤 ``` 또는 ~~~ 3개 이상.
 * 닫는 펜스 = 같은 문자·여는 길이 이상·뒤에 다른 글자 없음. 안 닫히면 끝까지 코드.
 * 백틱 펜스의 정보 문자열엔 백틱이 올 수 없다 — "```a``` 설명" 같은 줄은 인라인 코드.
 */
const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;

export function splitFences(body) {
  const segs = [""];
  let open = null;
  for (const line of String(body ?? "").split(/(?<=\n)/)) {
    const m = line.match(FENCE_RE);
    if (open) {
      segs[segs.length - 1] += line;
      if (m && m[1][0] === open[0] && m[1].length >= open.length && line.trim() === m[1]) {
        open = null;
        segs.push("");
      }
    } else if (m && !(m[1][0] === "`" && line.slice(line.indexOf(m[1]) + m[1].length).includes("`"))) {
      open = m[1];
      segs.push(line);
    } else segs[segs.length - 1] += line;
  }
  return segs;
}

/** 코드 블록을 뺀 본문 (코드 블록 자리는 빈 줄 하나) */
export function stripFences(body) {
  return splitFences(body)
    .map((seg, i) => (i % 2 === 1 ? "\n" : seg))
    .join("");
}

/** 코드 블록 밖 조각에만 fn 을 적용해 다시 잇는다 */
export function mapProse(body, fn) {
  return splitFences(body)
    .map((seg, i) => (i % 2 === 1 ? seg : fn(seg)))
    .join("");
}
