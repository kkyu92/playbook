import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import yaml from "js-yaml";
import { MODEL_CACHE_DIR } from "../lib/embedding-model.mjs";

const WORKFLOWS = ".github/workflows";

function modelCachePaths() {
  return fs.readdirSync(WORKFLOWS).filter((f) => f.endsWith(".yml")).flatMap((file) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS, file), "utf-8"));
    return Object.values(doc.jobs ?? {})
      .flatMap((job) => job.steps ?? [])
      .filter((s) => s.uses?.startsWith("actions/cache@") && s.with?.key?.startsWith("xenova-"))
      .map((s) => ({ file, path: s.with.path }));
  });
}

describe("임베딩 모델 캐시 위치", () => {
  it("워크플로가 저장하는 경로와 로더가 쓰는 경로가 같다", () => {
    const entries = modelCachePaths();
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) {
      expect(e.path.replace(/^~/, os.homedir()), e.file).toBe(MODEL_CACHE_DIR);
    }
  });

  it("모델은 공용 로더로만 부른다 (직접 import 하면 캐시 위치가 기본값으로 돌아감)", () => {
    const direct = fs.globSync("scripts/**/*.{mjs,js,ts}")
      .filter((f) => !f.includes("__tests__"))
      .filter((f) => fs.readFileSync(f, "utf-8").includes('import("@xenova/transformers")'));
    expect(direct.map((f) => f.split(path.sep).join("/"))).toEqual(["scripts/lib/embedding-model.mjs"]);
  });
});
