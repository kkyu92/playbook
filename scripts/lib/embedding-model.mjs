// 임베딩 모델 로더 — 모델 파일 저장 위치를 한 곳에서 정한다.
// 라이브러리 기본값은 node_modules 안이라, ~/.cache/huggingface 를 저장하는 워크플로 3개의
// 캐시가 한 번도 저장되지 않고 매번 모델을 다시 받았다 (cycle 1751).
import os from "os";
import path from "path";
import { EMBEDDING_MODEL } from "./embedding-config.mjs";

// 워크플로의 actions/cache `path: ~/.cache/huggingface` 와 같아야 한다 (embedding-model.test.mjs 가 대조)
export const MODEL_CACHE_DIR = path.join(os.homedir(), ".cache", "huggingface");

export async function loadEmbedder(model = EMBEDDING_MODEL) {
  const { pipeline, env } = await import("@xenova/transformers");
  env.cacheDir = MODEL_CACHE_DIR;
  return pipeline("feature-extraction", model);
}
