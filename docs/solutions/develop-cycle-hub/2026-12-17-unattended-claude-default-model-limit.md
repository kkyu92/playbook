# [develop-cycle-hub] 무인 claude 실행이 기본 모델 한도에 걸려 멈춤

**날짜**: 2026-12-17
**발생 파일**: `~/.develop-cycle-hub/daily-fire.sh`, `watch.sh` / blog-autopilot `token-monitor-claude.yml`, `issue-agent.yml`
**관련 PR/커밋**: cycle 1745, 이슈 #6220
**재발 여부**: 한도를 인증 실패로 오분류한 사례는 5번째 (2026-07-24, 09-11, 10-17, 11-19, 12-16). 허브 사이클 중단은 이 원인으로는 처음

## 문제

03:21 예약 사이클이 `You've hit your Fable limit · resets Dec 20 at 7pm` 선택 화면에서 멈춰 사이클 0개. 04:00 점검이 FAIL 을 남겼고 09:00 에 재개됐다. 같은 날 워커 점검은 같은 문구를 "인증 실패, 재로그인 필요" 로 보냈다.

## 원인

1. 무인 실행에 `--model` 이 없어 `~/.claude-personal/settings.json` 의 기본 모델(fable)을 따랐다.
2. 워커의 한도 판별이 `weekly limit|usage limit` 만 찾아 모델 이름이 든 문구를 놓쳤다.

## 해결

- 허브: `daily-fire.sh`, `watch.sh` 에 `--model` 지정 (2026-12-17 09:00, cycle 1745 시작 전에 적용돼 있었음)
- 허브: `daily-check.sh` 가 한도 문구를 찾으면 알림과 로그에 원인으로 표시
- 워커: 수정안 전달, 미반영

## 사전 탐지 방법

`grep -nE "claude .*(-p|--print|--dangerously)"` 결과 중 `--model` 없는 줄 확인. 상세 설계는 위키 `infrastructure/claude-plan-rate-limit-cron-automation-resilience`.
