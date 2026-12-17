/** 제목 글자 목록을 문서 안에서 겹치지 않는 앵커 목록으로 바꾼다. 처음 나온 제목의 앵커에는 번호를 붙이지 않는다. */
export function headingIds(texts: string[]): string[] {
  const used = new Set<string>();
  return texts.map((text) => {
    const base = text.toLowerCase().replace(/[^a-z0-9가-힣\s]/g, "").replace(/\s+/g, "-") || "section";
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  });
}
