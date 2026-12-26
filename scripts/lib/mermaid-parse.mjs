/**
 * 실제 Mermaid 파서로 블록을 검사한다 — 화면(mermaid-renderer.tsx)이 쓰는 것과 같은 패키지.
 *
 * mermaid-fix.mjs 의 정규식은 아는 형태만 잡는다. 모르는 형태는 여기서 걸린다 (cycle 1747).
 *
 * Node 에는 DOM 이 없어 dompurify 가 빈 껍데기로 뜨고 라벨 정화 단계에서 죽는다. 여기서는 구문만
 * 보므로 dompurify 만 통과 함수로 바꾼다 (결과를 화면에 쓰지 않는다). 좌표 계산·그리기는 검사하지 않는다
 * (예외: 자기 자신을 품은 subgraph, gantt 날짜 해석).
 */
import { registerHooks } from "node:module";

const DOMPURIFY_STUB =
  "data:text/javascript,export default {addHook(){},removeHook(){},removeAllHooks(){},sanitize:(x)=>String(x)}";

let mermaidPromise;
function loadMermaid() {
  mermaidPromise ??= (async () => {
    const hooks = registerHooks({
      resolve: (specifier, context, next) =>
        specifier === "dompurify"
          ? { url: DOMPURIFY_STUB, shortCircuit: true }
          : next(specifier, context),
    });
    try {
      return (await import("mermaid")).default;
    } finally {
      hooks.deregister();
    }
  })();
  return mermaidPromise;
}

/**
 * @param {string} code - mermaid 블록 본문 (``` 제외)
 * @returns {Promise<null | {line: number, message: string}>} 정상이면 null. line 은 블록 안 1-based (모르면 1)
 */
export async function parseMermaid(code) {
  const mermaid = await loadMermaid();
  // sequenceDiagram 의 `box` 는 색 이름 판별에 window.CSS 를 쓴다 — 없으면 정상 블록도 오류로 보인다
  const hadWindow = "window" in globalThis;
  if (!hadWindow) globalThis.window = { CSS: { supports: () => false } };
  try {
    await mermaid.parse(code);
    // 구문은 맞지만 배치 단계에서 던지는 형태 — 묶음이 자기와 같은 id 의 노드를 품으면 순환이 된다
    const diagram = await mermaid.mermaidAPI.getDiagramFromText(code);
    const loop = diagram.db.getSubGraphs?.().find((g) => g.nodes.includes(g.id));
    if (loop) return { line: 1, message: `subgraph "${loop.id}" 안에 같은 id 의 노드가 있음 — 둘 중 하나의 id 를 바꾸세요` };
    // gantt 날짜는 그릴 때 작업 목록을 만들며 해석한다 — `2024-13-45` 는 구문 검사를 지나 화면에서만
    // "Invalid date" 로 깨졌다 (cycle 1940, headless Chrome mermaid.render 와 대조). getTasks 가 같은 해석을 한다
    if (diagram.type === "gantt") diagram.db.getTasks();
    return null;
  } catch (err) {
    const text = String(err?.message ?? err);
    const line = Number(text.match(/on line (\d+)/)?.[1] ?? 1);
    return { line, message: text.split("\n").slice(0, 2).join(" ").slice(0, 300) };
  } finally {
    if (!hadWindow) delete globalThis.window;
  }
}
