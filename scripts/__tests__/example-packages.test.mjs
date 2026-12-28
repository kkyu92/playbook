import { describe, expect, it } from "vitest";
import { extractExamplePackages, findMissingPackages, findAssumedImports } from "../lib/example-packages.mjs";

const block = (lang, code) => "본문\n\n```" + lang + "\n" + code + "\n```\n";
const names = (body) => extractExamplePackages(body).map((p) => `${p.registry}:${p.name}`);

describe("extractExamplePackages", () => {
  it("JS import 에서 패키지 이름만 뽑는다 (하위 경로·내장 모듈·상대 경로·별칭 제외)", () => {
    const code = [
      'import { createOpenAI } from "@spanlens/sdk/openai";',
      "import React from 'react';",
      'import "server-only";',
      'const a = require("lodash/fp");',
      'const b = await import("zod");',
      'import fs from "fs";',
      'import { test } from "node:test";',
      'import { x } from "./local";',
      'import { y } from "@/lib/y";',
      'import z from "~/z";',
    ].join("\n");
    expect(names(block("ts", code))).toEqual([
      "npm:@spanlens/sdk", "npm:react", "npm:server-only", "npm:lodash", "npm:zod",
    ]);
  });

  it("여러 줄 import 도 읽는다", () => {
    expect(names(block("typescript", 'import {\n  A,\n  B,\n} from "flats-cli";'))).toEqual(["npm:flats-cli"]);
  });

  it("설치 명령에서 옵션·버전·파일을 빼고 뽑는다", () => {
    const code = [
      "npm install -g flats-cli@1.2.0 && flats serve .",
      "pnpm add -D @scope/tool@latest typescript",
      "npx -y ccinv --html",
      'pip install "fastapi[all]>=0.1" CTX==1.0  # 주석 단어',
      "pip install -r requirements.txt",
      "pip install -e .",
      "npm install",
      "npm install $PKG ./local.tgz",
      "uv add httpx",
    ].join("\n");
    expect(names(block("bash", code))).toEqual([
      "npm:flats-cli", "npm:@scope/tool", "npm:typescript", "npm:ccinv", "pypi:fastapi", "pypi:ctx", "pypi:httpx",
    ]);
  });

  it("값을 받는 옵션의 값은 패키지가 아니다", () => {
    const code = "pip install --index-url https://x.test/simple -t out torch\nnpm i --registry https://r.test left-pad";
    expect(names(block("sh", code))).toEqual(["pypi:torch", "npm:left-pad"]);
  });

  it("일회 실행 명령(dlx·exec·bun x)은 첫 패키지만 — 뒤는 그 명령의 인자다 (cycle 1989)", () => {
    // shadcn 블록 이름(sidebar-07)은 npm 에 없어 정상 예제가 "없는 패키지" 로 거부됐다
    const code = [
      "pnpm dlx shadcn@latest add sidebar-07",
      "yarn dlx create-hono my-app",
      "npm exec -- prisma-kysely generate",
      "bun x cowsay hello",
      "uv tool run ruff check .",
    ].join("\n");
    expect(names(block("bash", code))).toEqual([
      "npm:shadcn", "npm:create-hono", "npm:prisma-kysely", "npm:cowsay", "pypi:ruff",
    ]);
  });

  it("create 명령은 create-<이름> 패키지를 실행한다, 전역 설치·도구 설치도 본다 (cycle 1989)", () => {
    const code = [
      "npm create vite@latest my-app -- --template react",
      "pnpm create @vitejs/app demo",
      "yarn create @scope",
      "npm init -y",
      "yarn global add flats-cli",
      "uv tool install ruff",
    ].join("\n");
    expect(names(block("bash", code))).toEqual([
      "npm:create-vite", "npm:@vitejs/create-app", "npm:@scope/create", "npm:flats-cli", "pypi:ruff",
    ]);
  });

  it("npm 의 --workspace/-w 값은 패키지가 아니다 (cycle 1989)", () => {
    expect(names(block("bash", "npm install --workspace web lodash\nnpm i -w packages/api zod"))).toEqual([
      "npm:lodash", "npm:zod",
    ]);
  });

  it("본문 인라인 코드의 설치 명령도 본다, 글 설명과 text 블록은 보지 않는다", () => {
    expect(names("`pip install CTX` 로 설치한다. npm install 은 생략.")).toEqual(["pypi:ctx"]);
    expect(names(block("text", "npm install nope"))).toEqual([]);
  });

  it("Shiki 가 셸로 그리는 다른 표기와 bash 아닌 셸의 설치 명령도 읽는다 (cycle 1991)", () => {
    for (const lang of ["shellscript", "shellsession", "fish", "powershell", "ps1", "nu"]) {
      expect(extractExamplePackages("```" + lang + "\nnpm install fakepkg-zzz\n```\n")).toEqual([{ registry: "npm", name: "fakepkg-zzz" }]);
    }
  });
});

describe("findMissingPackages", () => {
  const body = block("ts", 'import a from "@spanlens/node";\nimport b from "zod";');
  const fake = (map) => async (url) => ({ status: map[decodeURIComponent(url).split("/").slice(3).join("/")] ?? 200 });

  it("레지스트리가 404 로 답한 것만 없는 패키지로 본다", async () => {
    const r = await findMissingPackages(body, { fetchImpl: fake({ "@spanlens/node": 404 }) });
    expect(r.missing.map((p) => p.name)).toEqual(["@spanlens/node"]);
    expect(r.unknown).toEqual([]);
  });

  it("장애·네트워크 오류는 없는 것으로 단정하지 않고 따로 알린다", async () => {
    const r = await findMissingPackages(body, { fetchImpl: fake({ "@spanlens/node": 503 }) });
    expect(r.missing).toEqual([]);
    expect(r.unknown.map((p) => p.name)).toEqual(["@spanlens/node"]);
    const down = await findMissingPackages(body, { fetchImpl: async () => { throw new Error("offline"); } });
    expect(down.missing).toEqual([]);
    expect(down.unknown).toHaveLength(2);
  });
});

describe("findAssumedImports (cycle 1784)", () => {
  const ts = (line) => "```typescript\n" + line + "\n```";
  const py = (line) => "```python\n" + line + "\n```";

  it("가정이라고 적어 둔 import 를 찾는다", () => {
    expect(findAssumedImports(ts('import { Agent } from "@trueforge/sdk"; // 가정된 SDK'))).toHaveLength(1);
    expect(findAssumedImports(ts("import { JevClient } from '@typesafe-ai/jev'; // Hypothetical Jev SDK"))).toHaveLength(1);
    expect(findAssumedImports(py("from fenic import DataFrame, SemanticEngine # fenic 라이브러리 가정"))).toHaveLength(1);
    expect(findAssumedImports(py("import qwen_sdk  # 가상의 패키지"))).toHaveLength(1);
  });

  it("프로젝트 안의 파일, 설명 없는 import, 코드 밖의 글은 제외한다", () => {
    expect(findAssumedImports(ts('import { db } from "./db"; // 프로젝트에 있다고 가정'))).toEqual([]);
    expect(findAssumedImports(py("from .client import Client  # 가상의 클라이언트"))).toEqual([]);
    expect(findAssumedImports(ts('import { z } from "zod"; // 스키마 검사'))).toEqual([]);
    expect(findAssumedImports("import 문은 가상의 예다")).toEqual([]);
    expect(findAssumedImports(ts("const x = 1; // 가상의 값"))).toEqual([]);
  });
});
