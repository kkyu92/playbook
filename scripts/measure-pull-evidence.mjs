#!/usr/bin/env node
/**
 * Hub-Pull Evidence Tracking — measure-pull-evidence.mjs
 *
 * 워커 repo 의 git log 에서 'from-hub:' 컨벤션 라인 grep → Pull 3+4 측정.
 *
 * 사용:
 *   node scripts/measure-pull-evidence.mjs [--since=DATE] [--worker=PATH]
 *
 * 옵션:
 *   --since   ISO date (default: 7일 전)
 *   --worker  단일 워커 repo path (로컬 클론으로 측정)
 *   --local   GitHub API 대신 로컬 클론 사용 (fetch 안 한 클론은 오래된 값)
 *
 * 기본은 workers.config.json 의 워커 전체를 GitHub API(기본 브랜치)로 측정한다.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { classifyMessages } from './lib/pull-evidence.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);

const sinceDays = args.sinceDays ? parseInt(args.sinceDays, 10) : 7;
const sinceDate = args.since ?? (() => {
  const d = new Date();
  d.setDate(d.getDate() - sinceDays);
  return d.toISOString().slice(0, 10);
})();

const HOME = process.env.HOME;
// 워커 등록부(workers.config.json)에서 읽는다 — 손으로 쓴 목록은 silver-autopilot 을 빠뜨렸다 (cycle 1877).
// 로컬 경로는 ~/projects/<저장소 이름> 관례. 클론이 없으면 아래에서 NOT_FOUND 로 표시된다.
const WORKERS_CONFIG = JSON.parse(
  fs.readFileSync(new URL('../workers.config.json', import.meta.url), 'utf8')
);
const DEFAULT_WORKERS = Object.entries(WORKERS_CONFIG.workers).map(([name, w]) => ({
  name,
  repo: w.repo,
  path: `${HOME}/projects/${w.repo.split('/')[1]}`,
}));

const workers = args.worker
  ? [{ name: path.basename(args.worker), path: args.worker }]
  : DEFAULT_WORKERS;

// 1순위: GitHub API (기본 브랜치). 로컬 클론은 fetch 하지 않으면 멈춰 있다 —
// cycle 1878 실측: moneyball 로컬 최종 12-13, 실제 12-16 이후 5건인데 0 으로 측정. 클론 없는 워커도 측정 가능.
function apiMessages(repo) {
  const out = execFileSync(
    'gh',
    ['api', '--paginate', `repos/${repo}/commits?since=${sinceDate}T00:00:00Z&per_page=100`, '-q', '.[].commit.message | @json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return out.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

// 2순위 (gh 실패 / --worker 지정): 로컬 클론. total 과 from-hub 를 같은 범위(HEAD)로 센다.
function localMessages(workerPath) {
  const out = execFileSync(
    'git',
    ['-C', workerPath, 'log', `--since=${sinceDate}`, '--pretty=format:%B%x00'],
    { encoding: 'utf8' }
  );
  return out.split('\0').map((m) => m.trim()).filter(Boolean);
}

function localLastCommit(workerPath) {
  try {
    return execFileSync('git', ['-C', workerPath, 'log', '-1', '--format=%cs'], { encoding: 'utf8' }).trim();
  } catch {
    return '?';
  }
}

function collect(w) {
  if (w.repo && !args.local) {
    try {
      return { source: 'api', messages: apiMessages(w.repo) };
    } catch (e) {
      console.error(`[warn] ${w.name}: gh api 실패 → 로컬 클론으로 대체 (${String(e.message).split('\n')[0]})`);
    }
  }
  if (!fs.existsSync(w.path)) return null;
  return { source: `local(최종 ${localLastCommit(w.path)})`, messages: localMessages(w.path) };
}

console.log(`# Hub-Pull Evidence — measurement (since ${sinceDate})\n`);

const headers = ['worker', 'total', 'from-hub', 'wiki', 'issue', 'memory', 'cross-update', 'other', 'rate', 'source'];
console.log(headers.join('\t'));
console.log(headers.map(() => '---').join('\t'));

const totals = { workers: 0, total: 0, fromHub: 0, wiki: 0, issue: 0, memory: 0, cross: 0, other: 0 };

for (const w of workers) {
  const got = collect(w);
  if (!got) {
    console.log(`${w.name}\tNOT_FOUND`);
    continue;
  }
  const c = classifyMessages(got.messages);
  const rate = c.total > 0 ? ((c.fromHub / c.total) * 100).toFixed(1) + '%' : '0%';
  console.log([w.name, c.total, c.fromHub, c.wiki, c.issue, c.memory, c.cross, c.other, rate, got.source].join('\t'));
  totals.workers += 1;
  totals.total += c.total;
  totals.fromHub += c.fromHub;
  totals.wiki += c.wiki;
  totals.issue += c.issue;
  totals.memory += c.memory;
  totals.cross += c.cross;
  totals.other += c.other;
}

console.log(headers.map(() => '---').join('\t'));
const sumRate = totals.total > 0 ? ((totals.fromHub / totals.total) * 100).toFixed(1) + '%' : '0%';
console.log(
  ['SUM', totals.total, totals.fromHub, totals.wiki, totals.issue, totals.memory, totals.cross, totals.other, sumRate].join('\t')
);

console.log(`\n# Notes`);
console.log(`- baseline target: ≥ 30% (cycle 당 0.3+ from-hub)`);
console.log(`- 측정 기간: 직전 ${sinceDays}일 (--sinceDays=N 또는 --since=ISO 로 조정)`);
console.log(`- source 형식: wiki/<slug> | issue #N | memory/<slug> | cross-update-shadow | <SHA>`);
