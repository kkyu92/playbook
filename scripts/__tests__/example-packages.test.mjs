import { describe, expect, it } from "vitest";
import { extractExamplePackages, findMissingPackages } from "../lib/example-packages.mjs";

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

  it("본문 인라인 코드의 설치 명령도 본다, 글 설명과 text 블록은 보지 않는다", () => {
    expect(names("`pip install CTX` 로 설치한다. npm install 은 생략.")).toEqual(["pypi:ctx"]);
    expect(names(block("text", "npm install nope"))).toEqual([]);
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
