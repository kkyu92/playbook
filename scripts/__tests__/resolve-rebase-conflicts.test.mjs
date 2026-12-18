import { describe, expect, it } from "vitest";
import { mergeConnectionSets, mergeConnectionsConflict } from "../resolve-rebase-conflicts.mjs";

const doc = (conn, body = "본문") => `---\ntitle: t\nconnections: [${conn.join(", ")}]\nstatus: draft\n---\n\n${body}\n`;

describe("mergeConnectionSets", () => {
  it("한쪽이 교체한 연결은 빼고, 다른 쪽이 더한 연결은 남긴다", () => {
    expect(mergeConnectionSets(["a", "b", "x"], ["a", "b", "y"], ["a", "b", "x", "z"])).toEqual(["a", "b", "y", "z"]);
  });
  it("양쪽이 같은 연결을 더하면 한 번만 남긴다", () => {
    expect(mergeConnectionSets(["a"], ["a", "z"], ["a", "z"])).toEqual(["a", "z"]);
  });
  it("theirs 쪽이 지운 연결도 뺀다", () => {
    expect(mergeConnectionSets(["a", "b"], ["a", "b", "c"], ["a"])).toEqual(["a", "c"]);
  });
});

describe("mergeConnectionsConflict", () => {
  it("connections 한 줄만 양쪽이 바꾼 경우 병합한다 (cycle 1768 × Daily Ingest 재현)", () => {
    const out = mergeConnectionsConflict(doc(["a", "x"]), doc(["a", "y"]), doc(["a", "x", "z"]));
    expect(out).toBe(doc(["a", "y", "z"]));
  });
  it("본문이 한쪽만 바뀌었으면 그 변경을 유지한다", () => {
    const out = mergeConnectionsConflict(doc(["a"]), doc(["a", "y"], "새 본문"), doc(["a", "z"]));
    expect(out).toBe(doc(["a", "y", "z"], "새 본문"));
  });
  it("본문도 양쪽이 다르게 바꿨으면 풀지 않는다", () => {
    expect(mergeConnectionsConflict(doc(["a"]), doc(["a", "y"], "우리 본문"), doc(["a", "z"], "저쪽 본문"))).toBeNull();
  });
  it("connections 줄이 없으면 풀지 않는다", () => {
    expect(mergeConnectionsConflict("---\ntitle: t\n---\n", doc(["a"]), doc(["b"]))).toBeNull();
  });
});
