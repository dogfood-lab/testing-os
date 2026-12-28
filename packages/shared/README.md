# @dogfood-lab/shared

Zero-dependency leaf helpers shared across `@dogfood-lab/*` workspace packages. Uses only Node.js built-in modules (`node:fs`, `node:crypto`).

## Exports

- `@dogfood-lab/shared/atomic-write.js` — `atomicWriteFileSync`
- `@dogfood-lab/shared/rename-with-retry.js` — `renameWithRetry`
- `@dogfood-lab/shared/unsafe-segment.js` — `UNSAFE_SEGMENT`, `isUnsafeSegment`
- `@dogfood-lab/shared/log-stage.js` — `logStage`, `shouldEmitHuman`, `formatHumanBanner`
