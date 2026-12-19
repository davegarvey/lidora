# Tasks

## 1. Sidebar toggle behavior

- [x] 1.1 Update the feed-row click handler to reuse the existing clear-selection path when the clicked feed is already selected, and verify unselected feeds still use the existing selection path.
- [x] 1.2 Add and update rendered sidebar interaction coverage for toggling a selected feed off with and without active tags, and verify `tests/river-selection.test.tsx` and `tests/navigation.test.tsx` pass with the expected scope and river items.
- [x] 1.3 Update the combined feed and tag filter documentation in `README.md`, and verify it describes clicking the selected feed again to restore all items.

## 2. Integration verification

- [x] 2.1 Run typechecking, linting, the full unit test suite, and strict OpenSpec change validation; verify all commands pass.

## Workflow follow-up

- Archive the completed change so its delta is applied to `openspec/specs/builtin-all-tag/spec.md`.
- Run `npm run spec:validate` and verify the archived main specs pass strict validation.
