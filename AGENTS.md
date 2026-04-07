# AGENTS.md

## Project Purpose
This repository contains the Obsidian plugin `obsidian-apple-reminders-plugin` (`manifest.json`) for Apple Reminders integration on macOS desktop.

The current codebase provides:
- A dedicated Obsidian view (`apple-reminders-native-view`) for lists and reminders.
- Drag-and-drop from the view into Markdown notes.
- Bidirectional completion sync between note-linked reminders and Apple Reminders.
- Two backend paths: AppleScript (`node-osascript`) and an optional native Swift helper (`ar-reminders-helper`) using EventKit.

## Runtime and Stack
- Plugin runtime: TypeScript + CSS.
- Optional companion binary: SwiftPM package in `native/ar-reminders-helper`.
- Bundler: `esbuild` (`esbuild.config.mjs`) outputting `main.js`.
- Type checking: `tsc` with `noImplicitAny` and `strictNullChecks`.
- Obsidian mode: desktop-only (`isDesktopOnly: true`).

## Repository Layout
- `src/main.ts`: plugin entrypoint, settings bootstrap, view/commands registration, cache hydration, link manager registration.
- `src/ui/reminders-apple-view.ts`: main sidebar/content UI, list/reminder rendering, refresh logic, and in-view toggles.
- `src/ui/settings.ts`: settings schema/defaults + `RemindersSettingTab` UI.
- `src/features/reminder-link-manager.ts`: editor drop/change/file-open sync, orphan handling, `apple-reminder` code block renderer.
- `src/features/reminder-markdown.ts`: parsing/formatting for linked checkboxes and embedded reminder cards.
- `src/features/drag-drop-payload.ts`: drag payload schema and MIME type (`application/x-obsidian-apple-reminders`).
- `src/features/editor-drop-handler.ts`: handles drops into the Obsidian editor; manages insertion line indicators, drag-over visuals, format popover, and the actual `handleEditorDrop` logic. Guards against insertion inside markdown tables or fenced code blocks. Uses `buildReminderInsertText` from `reminder-markdown.ts`.
- `src/features/linked-checkbox-sync.ts`: bidirectional completion sync between linked note checkboxes and Apple Reminders; parses refs via `parseLinkedReminderRefs`, computes changed checkboxes, applies refresh to note content, and pushes state through `RemindersDataService.setReminderCompletedById`.
- `src/features/note-creator.ts`: creates a new Obsidian note pre-linked to a reminder; uses `buildEmbeddedCardBlockFromSource` and `pickFolder` (from `folder-suggest-modal.ts`). Uses the file-local `CTX = 'NoteCreator'` pattern.
- `src/data/reminders-data.service.ts`: central data facade, backend selection, helper discovery, cache wiring, ID-based link sync APIs. Re-exports `RemindersPermissionError` and `isRemindersPermissionError` for backward compatibility.
- `src/data/errors.ts`: `RemindersPermissionError`, `isRemindersPermissionError`, `normalizePermissionError`. Import from here in new code to avoid circular dependencies.
- `src/data/applescript-parser.ts`: low-level AppleScript result parsing (`normalizeAppleScriptResult`, `readAppleScriptRecordField`, `escapeAppleScriptString`). Used by the data service for ID-based sync calls.
- `src/data/applescript-backend.ts`: AppleScript backend implementation.
- `src/data/native-backend.ts`: native CLI backend implementation.
- `src/data/reminders-backend.ts`: shared backend contract.
- `src/data/reminder-link-state.ts`: `ReminderLinkState`, `parseReminderLinkState` (AppleScript-shaped records), `parseNativeCliReminderRecord` (native helper JSON), `fromBackendReminderState`.
- `src/data/constants.ts`: exports `APPLE_DATE_FORMAT` — the date string format used when parsing AppleScript date output.
- `src/data/apple-integration.ts`: AppleScript executor with timeout and profiling logs.
- `src/data/file-cache-store.ts`: vault-local cache file read/write.
- `src/data/list-appearance.ts`: list emblem/color normalization and icon loading.
- `src/models/shared.models.ts`: shared list/reminder/count model types.
- `types/node-osascript.d.ts`: local typing shim for `node-osascript`.
- `icons/`: list icon SVG assets used by `list-appearance.ts`.
- `native/ar-reminders-helper/`: SwiftPM helper source.
- `build-native-helper.sh`: builds helper and installs `bin/ar-reminders-helper`.
- `test-vault/`: local development vault target for copied build artifacts.

Reference/non-runtime material:
- `research/`
- `local-reminders-scripts/`
- `docs/RemindersPlugin.gif`

## Verified Commands
Run commands from the plugin root (`.obsidian/plugins/obsidian-apple-reminders-plugin`).

| Command | Status | What it does |
| --- | --- | --- |
| `npm run dev` | Verified | Starts `dev-build` + `dev-copy` watchers via `concurrently`. |
| `npm run dev-build` | Verified (via `npm run dev`) | esbuild watch build. |
| `npm run dev-copy` | Verified (via `npm run dev`) | Copies `main.js` and `manifest.json` into `test-vault/.obsidian/plugins/obsidian-apple-reminders-plugin/` and watches them. |
| `npm run build` | Verified | Runs `tsc -noEmit -skipLibCheck` then production esbuild bundle to `main.js`. |
| `npm run dev-build -- production` | Verified | One-shot production build using the same esbuild config. |
| `bash build-native-helper.sh` | Verified | Builds `native/ar-reminders-helper` and installs `bin/ar-reminders-helper`. |
| `npm test` | Verified | Runs the full vitest suite once (vitest; includes backend contract tests). |
| CI (GitHub Actions) | Verified | On push/PR: `pnpm install --frozen-lockfile` → `pnpm test` → `pnpm run build` on `ubuntu-latest` (`.github/workflows/ci.yml`). |
| `npm run test:watch` | Verified | vitest in watch mode for active development. |
| `npm run test:coverage` | Verified | vitest with V8 coverage for the six core modules. |
| `npm run deploy` | Verified | **Tests must pass first.** Runs `npm test` → `npm run build` → `scripts/deploy.mjs`. Aborts on any failure. |
| `npm run version` | Verified from script definition | Updates `manifest.json` + `versions.json` via `version-bump.mjs`. |

Setup:
- No custom setup script exists.
- Use `npm install` when dependencies are not present.

## Architecture and Data Flow Notes
- All plugin data access should go through `RemindersDataService`.
- Backend selection is centralized in `ensureBackend()` based on settings + helper availability.
- Helper lookup order is fixed: plugin-local `bin/ar-reminders-helper`, then global `~/Library/Application Support/obsidian-apple-reminders-plugin/ar-reminders-helper`.
- Linked note sync is ID-based using `getReminderStatesByIds(ids)` and `setReminderCompletedById(id, completed)`.
- `ReminderLinkManager` uses sync locks (`editorSyncLock`, `withEditorLock`) to avoid event feedback loops.
- Embedded reminder cards use fenced code blocks with language `apple-reminder`.
- Inline linked checkboxes use HTML ID comments `<!-- reminder-id: ... -->`.

## Conventions and Existing Implementation Patterns
- Keep edits in `src/**`; treat top-level `main.js` as generated output.
- Follow file-local style (tabs/single quotes are common in current TypeScript files).
- Keep the `CTX` constant + `Logger.debug/info/error` pattern for logs.
- Use `PerfTracer.startInteraction(...)` and `interaction.step(...)` for non-trivial async flows.
- Keep parser/formatter logic in `reminder-markdown.ts`; keep editor/view side effects in `reminder-link-manager.ts`.
- For AppleScript string escaping and result parsing, use helpers from `applescript-parser.ts` (`escapeAppleScriptString`, `normalizeAppleScriptResult`, `readAppleScriptRecordField`). Do not duplicate parsing logic elsewhere.
- Import `RemindersPermissionError` / `isRemindersPermissionError` from `src/data/errors.ts` in new code (the service re-exports them for older imports, but prefer the direct source to avoid circular dependencies).
- If you add backend capabilities, update `src/data/reminders-backend.ts`, `src/data/native-backend.ts`, and either `src/data/applescript-backend.ts` or `src/data/reminders-data.service.ts` fallback logic.
- Preserve icon contracts: emblem keys in `list-appearance.ts` must map to real filenames in `icons/`.

## Safe Change Rules for Agents
1. Make the smallest possible change in the owning layer.
2. Do not bypass `RemindersDataService` from UI/features.
3. Preserve ID-based sync paths; avoid reintroducing name-only mutations for linked-note sync.
4. If changing reminder markdown formats, update both parser and writer logic together.
5. If changing helper CLI arguments, update both `native/ar-reminders-helper/Sources/ARRemindersHelper/main.swift` and `src/data/native-backend.ts`.
6. Rebuild after changes with `npm run build`.
7. Do not manually edit copied dev artifacts in `test-vault/.obsidian/plugins/...`; regenerate via `npm run dev`.

## Test Coverage Policy

The automated test suite lives in `tests/` and is run with `npm test` (vitest). Tests **must pass** before a deployment (`npm run deploy` enforces this).

### Covered modules
These six modules have unit tests and their coverage is tracked via `npm run test:coverage`:
- `src/data/applescript-parser.ts` — AppleScript parsing (flagged fragile; full coverage required)
- `src/data/errors.ts` — permission error detection and normalization
- `src/data/reminder-link-state.ts` — AppleScript record → `ReminderLinkState` transforms
- `src/features/reminder-markdown.ts` — checkbox/card serialization, orphan marking, fenced-code guards
- `src/features/linked-checkbox-sync.ts` — checkbox state diffing and content refresh
- `src/features/drag-drop-payload.ts` — drag MIME type, payload build/read

### Backend contract tests (native vs AppleScript reminder state)

These guard **semantic parity** between the two ID-sync pipelines:

- **Native**: JSON from `ar-reminders-helper` (`states`, `set-completed`) → `parseNativeCliReminderRecord` → `fromBackendReminderState` (see `src/data/native-backend.ts` and `RemindersDataService` when the native backend is active).
- **AppleScript**: Executor output after `normalizeAppleScriptResult` → `parseReminderLinkState` (see `fetchReminderStatesByIds` in `src/data/reminders-data.service.ts`).

**Where:** `tests/backend-contract/`, with sanitized fixture pairs under `tests/fixtures/backend-contract/` (`native` + `applescript` JSON per scenario). Fixtures must not contain real reminder IDs or personal text.

**When to update:** Any change that affects how either pipeline builds a `ReminderLinkState` for the same logical reminder—especially `parseNativeCliReminderRecord`, `parseReminderLinkState`, `fromBackendReminderState`, or AppleScript record normalization in the data service—should update the paired fixtures and run `npm test`. Contract tests **complement** unit tests on `applescript-parser.ts` and `reminder-link-state.ts`; they do not replace them.

**CI:** The GitHub Actions workflow runs these tests on Linux (no macOS Reminders or helper binary required).

### When new tests are mandatory
Adding tests is **required** for any change that:
- Adds a new public function to a covered module (add at least the happy path + one edge case).
- Modifies parsing logic in `applescript-parser.ts` or `reminder-markdown.ts` (parser changes are high-risk; tests must cover the changed cases before the PR merges).
- Introduces a new sync state transition in `linked-checkbox-sync.ts` (e.g. new `behavior` value or orphan rule).
- Adds a new field to `ReminderLinkState` or `DragReminder` (add a round-trip test).
- Adds a new error class or detection heuristic to `errors.ts`.

### When tests are strongly encouraged but not blocking
- New UI components (`src/ui/`) or Obsidian lifecycle hooks — these are hard to unit-test but any pure helper extracted from them should be tested.
- New backend methods in `applescript-backend.ts` / `native-backend.ts` — integration-tested manually via the `test-vault`, but any pure data transformation extracted from them belongs in the unit suite or backend contract fixtures where it affects cross-backend parity.

### Mock notes
- `tests/__mocks__/obsidian.ts` stubs the `obsidian` package. Add stubs here when new modules under test import additional Obsidian APIs.
- Standalone `moment` does not parse `APPLE_DATE_FORMAT` (`"dddd, MMMM D, YYYY at h:mm:ss A"`) because the `a` token in `at` is treated as am/pm — tests that exercise date formatting should assert non-null return rather than a specific formatted string, and add a comment explaining this.

## Sensitive Files and Data
- `data.json` contains live user plugin settings (including list names/IDs and sync preferences).
- `cache.json` contains cached reminders metadata and can include reminder content in `cacheMode: full`.
- Scrub personal reminder text/IDs before sharing logs, diffs, or snapshots externally.

No dedicated secrets file or migration system exists in this repository.

## Generated or Fragile Areas
Generated/binary:
- `main.js` is generated by esbuild.
- `bin/ar-reminders-helper` is a compiled helper binary.
- `native/ar-reminders-helper/.build/` is SwiftPM build output.

Fragile logic areas:
- AppleScript result normalization/parsing in `src/data/applescript-parser.ts` (`normalizeAppleScriptResult`, `readAppleScriptRecordField`).
- Orphan detection/removal flow in `reminder-link-manager.ts`.
- Helper reminder ID matching in Swift (`calendarItemIdentifier` + `calendarItemExternalIdentifier`).
- Cache hydration ordering (`whenCacheReady` / `setCacheHydrationDone`) used before initial data load.

## Manual Validation Checklist
1. Run `npm run dev` and load the plugin in the included `test-vault`.
2. Open the Apple Reminders view and confirm lists/reminders load.
3. Drag reminder rows into a note as inline checkbox and embedded card.
4. Toggle completion in note and verify push + reconciliation behavior (including orphan handling).
5. Toggle completion in the sidebar view and verify row/count updates.
6. Switch backend mode (`auto`, `native`, `applescript`) and repeat a completion-sync check.
7. Run `npm run build` before finalizing changes.

## Source of Truth Note
When documentation conflicts, prefer current implementation under `src/**` and `native/**`.
`README.md` and `CLAUDE.md` include historical content that does not fully match the current source layout.
