## 1. Implementation

- [x] 1.1 Fetch due feeds without jitter on launch, return, idle catch-up and reconnection, without duplicate fetches
- [x] 1.2 Count returning as activity and refresh after an idle hide
- [x] 1.3 Reconcile newly stored articles during a cycle
- [x] 1.4 Handle a failed pull, an offline browser and an unreachable server

## 2. Verification

- [x] 2.1 Add scheduler, provider and browser tests, and confirm they fail on the previous code
- [x] 2.2 Compare launch and return timings before and after in a browser
- [x] 2.3 Update the README
