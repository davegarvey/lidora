# Tasks

## 1. Selection and scope

- [x] 1.1 Update `setRiverScope` to preserve tags for non-null feed selections and clear them for the null All reset, refresh stale state comments, and add fake-IndexedDB `AppProvider` coverage proving that tag → feed narrows the river without clearing the tag and that All clears both; verify with the new provider test file.
- [x] 1.2 Update `refreshTargetForSelection` to intersect a selected feed with active tags and return an empty target for a non-matching feed; add unit coverage for combined, feed-only, tag-only, unmatched, and refresh-label behavior and verify with `npm test -- tests/refresh-scope.test.ts`.
- [x] 1.3 Update the README filtering description to document feed selection within preserved tags and verify the delivered text matches the implemented behavior.

## 2. River status

- [x] 2.1 Replace the unread empty state's separate feed/tag error precedence with the shared scope calculator, add combined-scope status coverage, and verify with `npm test -- tests/river-loading.test.tsx`.

## 3. Integration validation

- [x] 3.1 Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `openspec validate preserve-tag-feed-scope --strict`; verify every command completes successfully.

## Workflow follow-up

- Archive the completed change with `openspec archive preserve-tag-feed-scope --yes` and inspect the updated main spec.
- Run `npm run spec:validate` after archiving.
- Commit with a conventional message, push `feat/preserve-tag-feed-scope`, open a PR, and merge it after the required checks and review.
