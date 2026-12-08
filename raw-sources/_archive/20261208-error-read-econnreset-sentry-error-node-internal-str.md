---
date: "2026-12-08"
source: "kkyu92/moneyballscore"
type: "worker-error"
payload_type: "error-log"
severity: "error"
fingerprint: "sentry-error-node-internal-stream-base-commons-221-productio"
first_seen: "2026-12-08T01:32:26.682Z"
environment: "production"
run_url: "https://sentry.io/organizations/kyu-au/issues/7887967300/events/0245c438abf2418fbd0321ea198cd794/"
---

## Error
`Error`: read ECONNRESET

## Stack (top 5)
```
  at TLSWrap.onStreamRead (node:internal/stream_base_commons:221)
```

## Context
- Environment: `production`
- Release: `[hex]`
- URL: (none)
- Culprit: `GET /api/kbo-scores`
- Timestamp: 1796693546.682

## Tags
- `environment`: `production`
- `handled`: `yes`
- `interface_type`: `exception`
- `layer`: `api-route`
- `level`: `error`
- `mechanism`: `generic`
- `os`: `Linux`
- `os.name`: `Linux`
- `route`: `kbo-scores`
- `runtime`: `node v24.22.3`
- `runtime.name`: `node`
- `release`: `[hex]`
- `server_name`: `169.254.7.107`
- `transaction`: `GET /api/kbo-scores`
- `turbopack`: `True`

## Triggered rule
`[hub] L3 production errors`

## Links
- Sentry: https://sentry.io/organizations/kyu-au/issues/7887967300/events/[hex]/
