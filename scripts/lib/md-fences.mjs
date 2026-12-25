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

/**
 * 펜스 코드 블록 목록 (cycle 1932). 화면(remark → language-<lang>) 과 같은 규칙:
 * lang = 정보 문자열 첫 단어 (대소문자 그대로), ``` 와 ~~~ 둘 다, 안 닫히면 끝까지.
 * code 는 여는 펜스의 들여쓰기만큼 각 줄 앞 공백을 걷어내고 닫는 펜스는 뺀다.
 * line 은 여는 펜스의 1-based 행. 이전엔 validate-content·generate-lesson 의 Mermaid 검사와
 * code-syntax 가 ``` 만 봐서 ~~~ 블록은 검사 밖, ~~~ 안의 ``` 예시는 진짜 블록으로 취급했다.
 */
export function extractFencedBlocks(body) {
  const blocks = [];
  let line = 1;
  splitFences(body).forEach((seg, i) => {
    if (i % 2 === 1) {
      const lines = seg.replace(/\n$/, "").split("\n");
      const [, indent, fence, info] = lines[0].match(/^([ \t]*)(`{3,}|~{3,})(.*)$/);
      let inner = lines.slice(1);
      const close = (inner[inner.length - 1] ?? "").trim();
      const closed = close.length >= fence.length && close === fence[0].repeat(close.length);
      if (closed) inner = inner.slice(0, -1);
      const strip = (l) => {
        let k = 0;
        while (k < indent.length && (l[k] === " " || l[k] === "\t")) k++;
        return l.slice(k);
      };
      blocks.push({
        lang: info.trim().split(/\s+/)[0] || "",
        fence,
        line,
        code: inner.map(strip).join("\n"),
        openLine: lines[0],
        closeLine: closed ? lines[lines.length - 1] : null,
      });
    }
    line += (seg.match(/\n/g) || []).length;
  });
  return blocks;
}

/** 코드 블록마다 fn(block) 을 불러 반환한 문자열(없으면 원래 블록) 로 바꿔 잇는다 */
export function mapFencedBlocks(body, fn) {
  const blocks = extractFencedBlocks(body);
  let k = 0;
  return splitFences(body)
    .map((seg, i) => {
      if (i % 2 === 0) return seg;
      const out = fn(blocks[k++], seg);
      return out == null ? seg : out;
    })
    .join("");
}
