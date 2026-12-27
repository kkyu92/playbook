// Quiz state persistence (client-side, localStorage)
// 글마다 마지막 선택·제출 여부만 저장한다.

const STATE_PREFIX = "quiz:state:";

// cycle 255 가 읽는 쪽(getDueReviews·quiz-widget)을 지우고 쓰는 쪽만 남겨,
// 제출할 때마다 아무도 읽지 않는 시도 로그(최대 500건)와 복습 일정이 쌓였다 (cycle 1970).
// 쓰기를 없애고, 이미 쌓인 값은 저장 시점에 지운다.
const LEGACY_KEYS = ["quiz:attempts", "quiz:reviews"];

export interface QuizState {
  selections: Record<number, number | null>;
  submitted: boolean;
  lastAttemptAt: string;
  score: number;
  total: number;
}

function isBrowser() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

/**
 * 저장값이 지금 문항과 맞는지 확인한다. `choiceCounts[i]` = i번 문항의 보기 수.
 * 모양이 다르거나(직접 편집·이전 형식) 문항 수·보기 수가 바뀌었으면 false —
 * 그대로 복원하면 렌더 중 TypeError 로 위키 페이지가 깨지거나 다른 문항의 답이 채점된다.
 */
export function isValidQuizState(value: unknown, choiceCounts: number[]): value is QuizState {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.submitted !== "boolean") return false;
  if (v.total !== choiceCounts.length) return false;
  const sel = v.selections;
  if (typeof sel !== "object" || sel === null || Array.isArray(sel)) return false;
  for (const [k, choice] of Object.entries(sel)) {
    const qIdx = Number(k);
    if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx >= choiceCounts.length) return false;
    if (choice === null) continue;
    if (!Number.isInteger(choice) || (choice as number) < 0 || (choice as number) >= choiceCounts[qIdx]) {
      return false;
    }
  }
  return true;
}

export function loadQuizState(slug: string, choiceCounts: number[]): QuizState | null {
  if (!isBrowser()) return null;
  try {
    const raw = localStorage.getItem(STATE_PREFIX + slug);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isValidQuizState(parsed, choiceCounts)) return parsed;
    localStorage.removeItem(STATE_PREFIX + slug);
    return null;
  } catch (err) {
    console.warn(
      `[quiz-storage] loadQuizState slug=${slug} failed:`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

export function saveQuizState(slug: string, state: QuizState | null): void {
  if (!isBrowser()) return;
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
    if (state === null) {
      localStorage.removeItem(STATE_PREFIX + slug);
    } else {
      localStorage.setItem(STATE_PREFIX + slug, JSON.stringify(state));
    }
  } catch (err) {
    console.warn(
      `[quiz-storage] saveQuizState slug=${slug} failed (quota?):`,
      err instanceof Error ? err.message : err
    );
  }
}
