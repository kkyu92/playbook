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

/**
 * 줄 앞 인용 표시(`> `) 를 depth 개까지 떼어 낸다 (cycle 1939). 인용문 안 코드 블록
 * (`> ```js`) 을 이전엔 본문으로 취급해 그 안 코드가 링크 치환·검사 대상이 됐다.
 * 반환: { depth: 실제로 뗀 개수, rest: 나머지, prefix: 뗀 원문 }
 */
function quotePrefix(line, max = Infinity) {
  let depth = 0;
  let len = 0;
  while (depth < max) {
    const m = line.slice(len).match(/^[ \t]{0,3}>[ \t]?/);
    if (!m) break;
    len += m[0].length;
    depth++;
  }
  return { depth, rest: line.slice(len), prefix: line.slice(0, len) };
}

const opensFence = (rest) => {
  const m = rest.match(FENCE_RE);
  if (!m) return null;
  // 백틱 펜스의 정보 문자열엔 백틱이 올 수 없다
  if (m[1][0] === "`" && rest.slice(rest.indexOf(m[1]) + m[1].length).includes("`")) return null;
  return m[1];
};

export function splitFences(body) {
  const segs = [""];
  let open = null; // { fence, depth }
  for (const line of String(body ?? "").split(/(?<=\n)/)) {
    if (open) {
      const q = quotePrefix(line, open.depth);
      if (q.depth < open.depth) {
        // 인용문이 끝나면 그 안의 코드 블록도 닫힌다 (CommonMark — 펜스 코드엔 lazy 연속 없음)
        open = null;
        segs.push("");
      } else {
        segs[segs.length - 1] += line;
        const m = q.rest.match(FENCE_RE);
        if (m && m[1][0] === open.fence[0] && m[1].length >= open.fence.length && q.rest.trim() === m[1]) {
          open = null;
          segs.push("");
        }
        continue;
      }
    }
    const q = quotePrefix(line);
    const fence = opensFence(q.rest);
    if (fence) {
      open = { fence, depth: q.depth };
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
 * code 는 인용 표시(`> `)와 여는 펜스의 들여쓰기만큼 각 줄 앞 공백을 걷어내고 닫는 펜스는 뺀다.
 * line 은 여는 펜스의 1-based 행. code·openLine·closeLine 엔 줄 끝 \r 이 없다 — 되쓸 땐 eol 로 잇는다. 이전엔 validate-content·generate-lesson 의 Mermaid 검사와
 * code-syntax 가 ``` 만 봐서 ~~~ 블록은 검사 밖, ~~~ 안의 ``` 예시는 진짜 블록으로 취급했다.
 */
export function extractFencedBlocks(body) {
  const blocks = [];
  let line = 1;
  splitFences(body).forEach((seg, i) => {
    if (i % 2 === 1) {
      // CRLF 파일 (cycle 1994): 여는 펜스 정규식 `(.*)$` 의 `.` 이 \r 을 못 넘어 match 가 null → 검사 전체가 죽었다.
      // 줄 끝 \r 은 떼어 코드·펜스 줄을 LF 기준으로 주고, 되쓰는 쪽은 eol 로 원래 줄바꿈을 복원한다
      const eol = /\r\n/.test(seg) ? "\r\n" : "\n";
      const lines = seg.replace(/\n$/, "").split("\n").map((l) => l.replace(/\r$/, ""));
      const q = quotePrefix(lines[0]);
      const [, indent, fence, info] = q.rest.match(/^([ \t]*)(`{3,}|~{3,})(.*)$/);
      const strip = (l) => {
        const rest = quotePrefix(l, q.depth).rest;
        let k = 0;
        while (k < indent.length && (rest[k] === " " || rest[k] === "\t")) k++;
        return rest.slice(k);
      };
      let inner = lines.slice(1);
      const close = strip(inner[inner.length - 1] ?? "").trim();
      const closed = inner.length > 0 && close.length >= fence.length && close === fence[0].repeat(close.length);
      if (closed) inner = inner.slice(0, -1);
      blocks.push({
        lang: info.trim().split(/\s+/)[0] || "",
        fence,
        line,
        code: inner.map(strip).join("\n"),
        // 코드 줄을 되쓸 때 앞에 붙일 것 — 인용 표시 + 여는 펜스 들여쓰기 (cycle 1939)
        prefix: q.prefix + indent,
        openLine: lines[0],
        closeLine: closed ? lines[lines.length - 1] : null,
        eol,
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
