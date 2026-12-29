import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { confidenceFieldErrors, dateFieldErrors, listFieldErrors, quizFieldErrors, sanitizeListFields, seriesFieldErrors, textFieldErrors } from "../lib/frontmatter-lists.mjs";

// cycle 1933: 목록 필드 타입 검사가 manifest 생성기에만 있어서, CI 가 빌드보다 먼저 돌리는
// `lint:wiki --strict` 는 connections: [42] 에서 파일 이름 없는 TypeError 로 죽었다.
// 문자열 한 줄이면 접두사 검사가 글자마다 경고를 49건 쏟았다.
const REPO = process.cwd();
const LINT = path.join(REPO, "scripts", "lint-content.mjs");

describe("listFieldErrors / sanitizeListFields", () => {
  it("문자열 배열·빈 값은 통과", () => {
    expect(listFieldErrors({ tags: ["a"], connections: [], workers: undefined })).toEqual([]);
    expect(listFieldErrors({ connections: null })).toEqual([]);
  });

  it("숫자·null 항목, 문자열 한 줄을 잡는다", () => {
    expect(listFieldErrors({ connections: ["a/b", 42] })).toEqual([expect.stringContaining("connections")]);
    expect(listFieldErrors({ connections: ["a/b", null] })).toHaveLength(1);
    expect(listFieldErrors({ tags: "a, b" })).toEqual([expect.stringContaining('string "a, b"')]);
  });

  it("같은 항목이 두 번 든 목록을 잡는다 (cycle 2012 — 화면 key 중복)", () => {
    expect(listFieldErrors({ tags: ["llm", "testing", "llm"] })).toEqual([expect.stringContaining('tags has duplicate items: ["llm"]')]);
    expect(listFieldErrors({ connections: ["a/b", "a/b"] })).toHaveLength(1);
    expect(listFieldErrors({ tags: ["LLM", "llm"] })).toEqual([]);
  });

  it("다른 검사용 값은 문자열만 남기고, 배열이 아니면 [] — 원본은 그대로", () => {
    const data = { connections: ["a/b", 42], tags: "a, b", workers: ["w"] };
    expect(sanitizeListFields(data)).toEqual({ connections: ["a/b"], tags: [], workers: ["w"] });
    expect(data.connections).toEqual(["a/b", 42]);
  });
});

describe("textFieldErrors — title·description (cycle 1935)", () => {
  it("줄바꿈이 든 제목·설명은 거부한다 — YAML |- 블록으로 저장된 생성 글 9편 (cycle 2011)", () => {
    expect(textFieldErrors({ title: "LLM Token Optimization \nDetecting X" })).toEqual([expect.stringContaining("title must be a single line")]);
    expect(textFieldErrors({ description: "a\r\nb" })).toEqual([expect.stringContaining("description must be a single line")]);
    expect(textFieldErrors({ title: "A — B" })).toEqual([]);
  });
  it("비어 있지 않은 문자열·값 없음은 통과 (없음은 manifest 필수 필드 검사 담당)", () => {
    expect(textFieldErrors({ title: "t", description: "d" })).toEqual([]);
    expect(textFieldErrors({})).toEqual([]);
  });

  it("숫자·불리언·빈 문자열을 잡는다 — 검색창 e.title.toLowerCase() 가 죽는 값", () => {
    expect(textFieldErrors({ title: 123 })).toEqual([expect.stringContaining("title must be a non-empty string, got: number 123")]);
    expect(textFieldErrors({ title: true, description: "  " })).toHaveLength(2);
  });
});

describe("dateFieldErrors — date·last_verified (cycle 1937)", () => {
  it("따옴표 YYYY-MM-DD 와 값 없음은 정상", () => {
    expect(dateFieldErrors({ date: "2026-12-01", last_verified: "2026-12-17" })).toEqual([]);
    expect(dateFieldErrors({ date: "2026-12-01" })).toEqual([]);
  });

  it("형식 틀린 last_verified 는 실패 — 대시보드는 '절대 안 오래됨', lint 는 '언제나 오래됨' 으로 갈라진다", () => {
    expect(dateFieldErrors({ last_verified: "2026.12.17" })[0]).toContain("last_verified");
    expect(dateFieldErrors({ last_verified: "미검증" })[0]).toContain("last_verified");
    expect(dateFieldErrors({ last_verified: "2026-13-45" })[0]).toContain("last_verified");
  });

  it("따옴표 없는 값(YAML Date)은 날짜를 보여 주며 실패", () => {
    expect(dateFieldErrors({ date: new Date("2026-12-24") })[0]).toContain("2026-12-24 (unquoted → YAML Date)");
  });
});

describe("단일 정의 — manifest 생성기와 lint 가 같은 검사를 쓴다", () => {
  it("generate-content-manifest 에 자체 목록 검사가 없다", () => {
    const src = fs.readFileSync(path.join(REPO, "scripts", "generate-content-manifest.mjs"), "utf-8");
    expect(src).toContain("listFieldErrors(data)");
    expect(src).not.toContain("must be a list of strings");
    expect(src).toContain("textFieldErrors(data)");
    expect(src).toContain("dateFieldErrors(data)");
    expect(src).not.toContain("data.date instanceof Date");
  });
});

describe("lint-content --strict — 목록 필드 타입", () => {
  let dir;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-lists-"));
    fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
    fs.copyFileSync(path.join(REPO, "src", "lib", "schema.ts"), path.join(dir, "src", "lib", "schema.ts"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  function lint(connections, args = ["--strict"], titleOfA) {
    fs.rmSync(path.join(dir, "content"), { recursive: true, force: true });
    const write = (slug, conn) => {
      const file = path.join(dir, "content", "agents", `${slug}.mdx`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `---\ntitle: ${slug === "a" && titleOfA !== undefined ? titleOfA : slug}\ncategory: agents\ndate: "2026-12-01"\ntags: [x]\ndescription: d\nstatus: complete\nconnections: ${conn}\n---\n본문\n`);
    };
    write("a", connections);
    write("b", "[agents/a]");
    return spawnSync("node", [LINT, ...args], { cwd: dir, encoding: "utf-8" });
  }

  it("정상 목록이면 목록 필드 0건", () => {
    const r = lint("[agents/b]");
    expect(r.stdout).toContain("Bad List Field:      0건");
  });

  it("숫자 항목이면 TypeError 대신 글 이름과 함께 strict 실패", () => {
    const r = lint("[agents/b, 42]");
    expect(r.stderr).not.toContain("TypeError");
    expect(r.stdout).toContain("agents/a: connections must be a list of strings");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("bad-list-field=1");
  });

  it("숫자 title 이면 글 이름과 함께 strict 실패 (cycle 1935)", () => {
    const r = lint("[agents/b]", ["--strict"], "123");
    expect(r.stdout).toContain("agents/a: title must be a non-empty string, got: number 123");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("bad-list-field=1");
  });

  it("형식 틀린 last_verified 면 글 이름과 함께 strict 실패 (cycle 1937)", () => {
    const r = lint("[agents/b]\nlast_verified: 2026.12.17");
    expect(r.stdout).toContain("agents/a: last_verified must be a quoted");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("bad-list-field=1");
  });

  it("문자열 한 줄이면 글자마다 접두사 경고를 내지 않는다", () => {
    const r = lint("agents/b");
    expect(r.stdout).toContain("Conn Prefix Missing: 0건");
    expect(r.stderr).toContain("bad-list-field=1");
  });

  it("--fix-* 는 잘못된 항목을 조용히 지우지 않고 멈춘다", () => {
    const r = lint("[agents/b, 42]", ["--fix-orphans"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("content/agents/a.mdx");
    expect(fs.readFileSync(path.join(dir, "content", "agents", "a.mdx"), "utf-8")).toContain("connections: [agents/b, 42]");
  });
});

// cycle 1936: quiz 모양은 어떤 검사도 보지 않았다. 한 줄 형식 options: [x, y] 는 자동 교정에서도 빠져
// 글 화면이 q.choices.map 에서 죽고, answer 가 문자열·범위 밖이면 정답을 골라도 항상 오답이다.
describe("quizFieldErrors", () => {
  const ok = { question: "Q?", choices: ["a", "b"], answer: 1 };
  it("정상 퀴즈·퀴즈 없음은 통과", () => {
    expect(quizFieldErrors({})).toEqual([]);
    expect(quizFieldErrors({ quiz: [ok, { ...ok, answer: 0, explanation: "e" }] })).toEqual([]);
  });
  it("choices 대신 options 면 안내와 함께 실패", () => {
    const [e] = quizFieldErrors({ quiz: [{ question: "Q?", options: ["a", "b"], answer: 0 }] });
    expect(e).toContain("quiz[0].choices");
    expect(e).toContain("options 가 아니라 choices");
  });
  it("answer 가 문자열·범위 밖·음수면 실패", () => {
    for (const answer of ["1", 2, -1, 0.5]) {
      expect(quizFieldErrors({ quiz: [{ ...ok, answer }] })[0]).toContain("quiz[0].answer");
    }
  });
  it("quiz 가 목록이 아니거나 항목이 객체가 아니면 실패", () => {
    expect(quizFieldErrors({ quiz: "x" })[0]).toContain("quiz must be a list");
    expect(quizFieldErrors({ quiz: ["x"] })[0]).toContain("quiz[0] must be an object");
  });
  it("보기 1개·빈 질문이면 실패", () => {
    expect(quizFieldErrors({ quiz: [{ ...ok, choices: ["a"], answer: 0 }] })[0]).toContain("choices");
    expect(quizFieldErrors({ quiz: [{ ...ok, question: "" }] })[0]).toContain("question");
  });
});

// cycle 1955: 화면 라벨은 CONFIDENCE_LABELS[confidence] — 정수가 아니면 빈칸. manifest 는 "1~5 숫자" 만 봤고 lint 는 안 봤다.
describe("confidenceFieldErrors", () => {
  it("1~5 정수·값 없음은 통과", () => {
    for (const confidence of [1, 3, 5, undefined]) expect(confidenceFieldErrors({ confidence })).toEqual([]);
  });
  it("소수·문자열·범위 밖이면 실패", () => {
    for (const confidence of [2.5, "3", 0, 6, true]) {
      expect(confidenceFieldErrors({ confidence })[0]).toContain("confidence must be an integer 1..5");
    }
  });
});

// cycle 1956: series: constructor 는 사이드바 subGroups[series].push 에서 모든 페이지를 죽였고, 미등록 이름은 저널 검사에서 빠졌다.
describe("seriesFieldErrors", () => {
  it("등록된 시리즈·값 없음은 통과", () => {
    for (const series of ["playbook-journal", undefined, null]) expect(seriesFieldErrors({ series })).toEqual([]);
  });
  it("prototype 이름·미등록 이름·문자열 아님은 실패", () => {
    for (const series of ["constructor", "__proto__", "toString", "harness-journal", 2026, true, ["playbook-journal"]]) {
      expect(seriesFieldErrors({ series })[0]).toContain("series must be one of playbook-journal");
    }
  });  // cycle 1984: journal 011 만 series 가 빠져 사이드바 저널 묶음 밖에 있었다
  it("slug 를 주면 저널 폴더 ↔ series 짝을 검사", () => {
    expect(seriesFieldErrors({ series: "playbook-journal" }, "journal/playbook-journal-011-x")).toEqual([]);
    expect(seriesFieldErrors({}, "agents/foo")).toEqual([]);
    expect(seriesFieldErrors({}, "journal/playbook-journal-011-x")[0]).toContain("content/journal/ 글은 series");
    expect(seriesFieldErrors({ series: "playbook-journal" }, "agents/foo")[0]).toContain("content/journal/ 글에만");
    expect(seriesFieldErrors({}, "journal\\playbook-journal-011-x.mdx")[0]).toContain("content/journal/ 글은 series");
    expect(seriesFieldErrors({})).toEqual([]);
  });
});
