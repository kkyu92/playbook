---
title: Claude CLI 사용량 한도가 "인증 실패 — 재로그인" 으로 보고됨
date: 2026-12-19
category: monitoring
recurrence: 5+
status: hub-classified / worker-fix-pending
related:
  - scripts/lib/monitoring-check.mjs
  - tests/monitoring-check.test.ts
---

## 증상

blog-autopilot `token-monitor-claude.yml` 이 `claude --print 'ok'` 실패를 critical
`claude-cli-token-dead-<날짜>` 로 허브에 보낸다. 안내는 "claude logout && claude login".
본문 stdout 을 보면 인증이 아니라 한도다:

```
You've hit your Fable limit · resets Dec 20 at 7pm (Asia/Seoul). Switch to another model to continue.
```

## 원인

워커의 한도 판정 정규식 3곳이 예전 문구만 안다.

| 파일 | 패턴 |
|---|---|
| `.github/workflows/token-monitor-claude.yml` | `grep -qiE "weekly limit\|usage limit"` |
| `src/lib/healthcheck.ts` `isTransient()` | `/weekly limit\|usage limit/i` |
| `scripts/daily-check.ts` | `/You've hit your limit/i` |

CLI 가 문구에 모델 이름을 넣으면서 (`hit your Fable limit`) 셋 다 빗나가고, 마지막 분기인
"인증 실패" 로 떨어진다. 동사도 바뀐다: 11/19~21 의 3건은 `You've reached your Fable 5 limit. /model to switch models.`
라 `hit your` 만 보는 패턴도 놓친다 (cycle 1786 허브 분류기가 그랬다, cycle 1790 보강).

## 이력

#4725 (2026-10-17), #5883·#5902 (11월), 11/19~21 3건 (`reached your`), 12/06 7건, #6220 (12/16, 12/18 재발) — 매번
"monitor false-positive" 로 닫기만 하고 정규식은 그대로였다. 허브 `~/.develop-cycle-hub/daily-check.sh`
는 이미 `hit your .{0,40}limit` 을 쓰고 있었다.

## 대응

- **허브 (cycle 1786 적용)**: `monitoring-check.mjs` 에 `claude-cli-usage-limit` 패턴.
  triage 때 `classifyMonitoringSignature(body)` 가 이 id 를 주면 재로그인 안내는 무시하고,
  문구의 reset 시각 이후 Auto-publish 성공을 확인한 뒤 닫는다.
- **워커 (미적용 — blog 세션 요청이 권한 모드 차이로 보류됨, TODOS P1)**: 위 3곳을 `(hit|reached) your (\S+ ){0,3}limit|weekly limit|usage limit`
  처럼 모델 이름을 허용하는 패턴으로. 고치면 fingerprint 가 `claude-cli-usage-limit-*` (warning) 로 바뀐다.

## 재발 판단

새 `claude-cli-token-dead-*` 이슈가 오면 stdout 줄부터 본다. 한도 문구면 이 문서,
`Invalid API key` / `/login` 류면 진짜 재인증 (`docs/runbook/claude-cli-renewal.md`, 워커 저장소).

## 검증 (cycle 1790)

`tests/monitoring-check.test.ts` 가 지어낸 문구 대신 `raw-sources/_archive/` 의
`claude-cli-token-dead` 원본 34건 전부를 분류기에 넣는다. 한도 17건은 전부 이 패턴,
`Failed to authenticate: OAuth session expired` 11건은 전부 미분류 (재인증 대상) 여야 통과.
