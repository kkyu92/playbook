import { describe, it, expect, beforeEach } from "vitest";
import { isValidQuizState, loadQuizState, saveQuizState } from "@/lib/quiz-storage";

// quiz-storage 는 브라우저 전용 — window·localStorage 를 흉내 낸다 (cycle 1970).
const store = new Map<string, string>();
(globalThis as Record<string, unknown>).window = {};
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const CHOICES = [4, 3]; // 2문항: 보기 4개, 3개
const good = { selections: { 0: 1, 1: 2 }, submitted: true, lastAttemptAt: "", score: 1, total: 2 };

describe("quiz-storage", () => {
  beforeEach(() => store.clear());

  it("저장한 상태를 그대로 복원한다", () => {
    saveQuizState("a", good);
    expect(loadQuizState("a", CHOICES)).toEqual(good);
  });

  it("미완성 선택(null·빈 칸)도 정상으로 본다", () => {
    expect(isValidQuizState({ ...good, submitted: false, selections: { 0: null } }, CHOICES)).toBe(true);
    expect(isValidQuizState({ ...good, submitted: false, selections: {} }, CHOICES)).toBe(true);
  });

  it.each([
    ["숫자", 123],
    ["문자열", "x"],
    ["배열", []],
    ["selections 없음", { submitted: true, total: 2 }],
    ["selections null", { ...good, selections: null }],
    ["submitted 문자열", { ...good, submitted: "true" }],
    ["문항 수 바뀜", { ...good, total: 3 }],
    ["없는 문항 번호", { ...good, selections: { 5: 0 } }],
    ["보기 범위 밖", { ...good, selections: { 1: 3 } }],
    ["소수 선택", { ...good, selections: { 0: 1.5 } }],
  ])("깨진 저장값은 버리고 지운다: %s", (_name, value) => {
    store.set("quiz:state:a", JSON.stringify(value));
    expect(loadQuizState("a", CHOICES)).toBeNull();
    expect(store.has("quiz:state:a")).toBe(false);
  });

  it("JSON 이 아니면 null", () => {
    store.set("quiz:state:a", "{not json");
    expect(loadQuizState("a", CHOICES)).toBeNull();
  });

  it("읽는 곳 없는 옛 기록(시도 로그·복습 일정)을 저장 시점에 지운다", () => {
    store.set("quiz:attempts", "[]");
    store.set("quiz:reviews", "{}");
    saveQuizState("a", good);
    expect([...store.keys()]).toEqual(["quiz:state:a"]);
  });
});
