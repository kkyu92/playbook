#!/usr/bin/env node
// GH_PAT 를 새로 발행할 때 골라야 할 저장소와 권한을 workers.config.json 에서 만든다.
// pat-expiry-check.yml 이 만료 알림 이슈 본문에 넣는다.
//
// cycle 1812: 이전 안내문은 "Selected repositories: kkyu92/playbook" 만 적어 두었다.
// 실제로는 notify-workers 가 워커 저장소에 이슈 코멘트를 달고, incident-followup 이 워커 커밋을,
// close-recovered-incidents 가 워커 실행 기록을 같은 토큰으로 읽는다. 안내대로 갱신하면
// 워커 전달이 전부 끊긴다 — silver-autopilot 하나가 빠져 생긴 #6218 이 그 축소판.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const HUB_PERMISSIONS = [
  "Contents: Read and write",
  "Pull requests: Read and write",
  "Issues: Read and write",
  "Workflows: Read and write",
];

// 워커 저장소에서 GH_PAT 로 하는 일 — 권한별 사용처를 같이 적어 둬야 나중에 줄일지 판단할 수 있다
export const WORKER_PERMISSIONS = [
  "Issues: Read and write (notify-workers.yml — 허브 변경 알림 코멘트·hub-update 라벨 / incident-followup.yml — lesson-pending 알림 생성·닫기·라벨)",
  "Contents: Read (incident-followup.yml — 워커 lesson 커밋 수집)",
  "Actions: Read (incident-auto-close.yml — 워커 실행 기록으로 복구 판정)",
];

export function workerRepos(config) {
  const workers = config?.workers ?? {};
  const repos = Object.values(workers)
    .map((w) => w?.repo)
    .filter((r) => typeof r === "string" && /^[\w.-]+\/[\w.-]+$/.test(r));
  return [...new Set(repos)].sort();
}

// registered 에는 있는데 workers 맵에서 저장소를 못 찾는 워커 — 안내 목록에서 조용히 빠지면
// 그 저장소 권한 없이 토큰을 발행하게 된다 (silver-autopilot 이 손 목록에서 빠졌던 1875~1877 과 같은 계열, cycle 1880)
export function unmappedWorkers(config, hubName = "playbook") {
  const workers = config?.workers ?? {};
  return (config?.registered ?? [])
    .filter((name) => name !== hubName)
    .filter((name) => !/^[\w.-]+\/[\w.-]+$/.test(workers[name]?.repo ?? ""))
    .sort();
}

export function requiredAccessMarkdown(config, hubRepo) {
  const repos = [hubRepo, ...workerRepos(config).filter((r) => r !== hubRepo)];
  const missing = unmappedWorkers(config);
  const lines = [
    ...(missing.length
      ? [
          `⚠️ 저장소를 알 수 없는 등록 워커: ${missing.map((m) => `\`${m}\``).join(", ")} — workers.config.json 의 workers.<이름>.repo 를 채운 뒤 이 저장소도 선택할 것`,
          "",
        ]
      : []),
    `Repository access → Only select repositories 에 **${repos.length}개 모두** 선택 (workers.config.json 기준):`,
    ...repos.map((r) => `- \`${r}\``),
    "",
    "Repository permissions — 선택한 저장소 전체에 똑같이 적용된다:",
    ...HUB_PERMISSIONS.map((p) => `- ${p}`),
    "- Actions: Read",
    "- Metadata: Read (자동)",
    "",
    "워커 저장소에서 이 토큰으로 하는 일:",
    ...WORKER_PERMISSIONS.map((p) => `- ${p}`),
  ];
  return lines.join("\n");
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const configPath = process.argv[2] ?? path.join(process.cwd(), "workers.config.json");
  const hubRepo = process.argv[3] ?? process.env.GITHUB_REPOSITORY ?? "kkyu92/playbook";
  const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  process.stdout.write(requiredAccessMarkdown(config, hubRepo) + "\n");
}
