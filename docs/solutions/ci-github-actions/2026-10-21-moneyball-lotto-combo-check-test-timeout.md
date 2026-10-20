# [ci-github-actions] moneyball combo-check-data.test.ts 5000ms 타임아웃 재발 패턴

**날짜**: 2026-10-21
**발생 파일**: `kkyu92/moneyballscore: src/lib/lotto/__tests__/combo-check-data.test.ts:5:3`
**관련 이슈**: hub #4732 (2026-10-19, branch `fix/cron-pr-merge-wait-for-ci`), #4880 (2026-10-20, branch `main`)
**재발 여부**: 2건 (서로 다른 커밋/브랜치, 동일 테스트 파일·동일 라인에서 timeout)

## 문제

moneyball CI 의 vitest 단계가 간헐적으로 실패:

```
##[error]Error: Test timed out in 5000ms.
If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".
 ❯ src/lib/lotto/__tests__/combo-check-data.test.ts:5:3
```

4744개 테스트 중 1개만 실패 (604/605 파일 통과) — 전체 스위트 성격이 아니라 이 파일 하나만 불안정. 두 사례 모두 환경(environment setup)이 620초대로 느리게 측정됨 — CI 러너 리소스 경합 시 이 테스트만 임계치(5000ms)를 넘기는 패턴으로 추정.

## 원인 (추정 — hub 은 moneyball 코드 read-only라 확정 불가)

`combo-check-data.test.ts` 의 5번째 줄 근처 테스트가 로또 조합 데이터 로딩/검증을 수행하는데, 기본 vitest `testTimeout`(5000ms) 안에 끝나지 않을 때가 있음. 데이터 파일 크기 증가 또는 CI 러너 cold-start 지연과 결합 시 간헐적으로 초과.

## 해결 (moneyball 레포 — hub 자율 처리 불가, R6 외부 레포)

```typescript
// Before
it('combo check loads data', () => { ... });

// After — 개별 타임아웃 상향 또는 vitest.config 전역 testTimeout 상향
it('combo check loads data', () => { ... }, 15000);
```

또는 `vitest.config.ts` 에 해당 스위트만 `testTimeout: 15000` 지정.

## 사전 탐지 방법

```bash
# moneyball 레포에서 실행 — 기본 5000ms 타임아웃 의존 테스트 탐색
grep -rn "describe\|it(" src/lib/lotto/__tests__/combo-check-data.test.ts
```

## 체크리스트

- [ ] moneyball `combo-check-data.test.ts` 타임아웃 값 상향 또는 로딩 로직 최적화
- [ ] 3번째 재발 시 hub 쪽 자동 dedup/재시도 고려 (현재는 매 재발마다 별도 inbound issue 생성)
- [ ] moneyball CI green 확인 (다음 push 후)

## 관련

- 허브 이슈: #4732 (2026-10-19), #4880 (2026-10-20)
- cycle_state: `~/.develop-cycle-hub/cycles/1591.json`
- 참고: [moneyball silent-drift MockResult 재발 패턴](./2026-05-08-moneyball-silent-drift-mockresult-type.md) — 같은 구조 (hub read-only, moneyball 워커 영역 fix 필요)
