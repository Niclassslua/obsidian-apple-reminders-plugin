# 10 — Cache & Backend

---

## TC-CB-001: Cache-first paint — lists render instantly from cache

**Component**: File cache store, view rendering
**Feature**: Lists render from cache before live data arrives
**Preconditions**: Cache mode = "Lists" or "Full". View has been loaded at least once (cache exists).

**Steps**:
1. Close and reopen Obsidian (or reload the plugin).
2. Open the Apple Reminders view immediately.
3. Observe the sidebar as it loads.

**Expected Result**: List rows appear instantly from cache, without waiting for the live Reminders fetch.

**Pass Criteria**:
- Lists are visible within <500ms of opening the view (cache-first paint).
- No full loading spinner precedes the list render.
- Lists may briefly update after the live fetch completes (counts, order).

---

## TC-CB-002: Cache-first paint — reminders render instantly from full cache

**Component**: File cache store
**Feature**: Reminders render from cache when full cache is enabled
**Preconditions**: Cache mode = "Full". The list was previously loaded (reminder cache exists).

**Steps**:
1. Reload plugin.
2. Open the view and click the previously loaded list.

**Expected Result**: Reminders appear instantly from cache, before the live fetch completes.

**Pass Criteria**:
- Reminder rows appear within ~100ms of clicking the list.
- A silent background refresh occurs, and if data changed, the diff is applied.

---

## TC-CB-003: Cache is stale — live data overrides cache on refresh

**Component**: Cache vs live data
**Feature**: Live fetch always overrides stale cache
**Preconditions**: Full cache enabled. A cached reminder exists.

**Steps**:
1. In Apple Reminders, change the name of a reminder that is in the cache.
2. Reload the plugin.
3. Open the view and click the list.

**Expected Result**: Initially the old name may show (from cache), then updates to the new name after live fetch.

**Pass Criteria**:
- After the live fetch completes, the reminder shows the updated name.
- No permanent stale data displayed.

---

## TC-CB-004: Cache file location and structure

**Component**: File cache store
**Feature**: `cache.json` is written to the plugin directory
**Preconditions**: Cache mode = "Lists".

**Steps**:
1. Load the view fully.
2. Open Finder and navigate to: `<vault>/.obsidian/plugins/obsidian-apple-reminders-plugin/`.
3. Open `cache.json` in a text editor.

**Expected Result**: File exists with valid JSON.

**Pass Criteria**:
- File exists at the expected path.
- JSON contains: `version`, `generatedAt` (timestamp), and `lists` array.
- Each list entry has: `name`, `id`, `color`, `emblem` (or null).
- `remindersByListName` is absent (or empty object) in "Lists" cache mode.

---

## TC-CB-005: Performance banner — appears when load is slow

**Component**: Performance banner (`.ar-perf-banner`)
**Feature**: Auto-suggested cache when load exceeds 2s or large reminder counts
**Preconditions**: Cache mode = "Off". Large number of reminders (>1000) or slow AppleScript.

**Steps**:
1. Load the plugin with cache off.
2. If reminders are large/slow, observe the content panel after loading.

**Expected Result**: A dismissible banner appears suggesting enabling the cache.

**Pass Criteria**:
- Banner is visible with a message about enabling caching.
- "Enable cache" button is present.
- "More options" button is present (leads to settings or cache dialog).
- "Don't ask again" button is present (suppresses future banners).

---

## TC-CB-006: Performance banner — "Enable cache" button works

**Component**: Performance banner
**Feature**: Clicking "Enable cache" enables full cache mode
**Preconditions**: Performance banner is visible.

**Steps**:
1. Click "Enable cache" on the performance banner.

**Expected Result**: A confirmation dialog appears or cache is immediately enabled.

**Pass Criteria**:
- Cache mode changes to "Full" (visible in settings).
- On next load, cache-first paint occurs.
- Banner no longer appears.

---

## TC-CB-007: Performance banner — "Don't ask again" suppresses future banners

**Component**: Performance banner
**Feature**: Dismissing permanently hides the banner
**Preconditions**: Performance banner is visible.

**Steps**:
1. Click "Don't ask again" on the banner.
2. Reload the plugin.
3. Load reminders again (even if slow).

**Expected Result**: The performance banner does not reappear.

**Pass Criteria**:
- Banner is absent after being dismissed.
- Suppression is persisted across plugin reloads.

---

## TC-CB-008: Native backend — faster than AppleScript for list fetching

**Component**: Native backend, performance
**Feature**: Native helper provides faster response times than AppleScript
**Preconditions**: Native helper installed. Performance measurements enabled.

**Steps**:
1. Set backend = "Native". Load reminders. Note timing from console table.
2. Set backend = "AppleScript". Load reminders. Note timing.

**Expected Result**: Native backend is measurably faster.

**Pass Criteria**:
- Native backend fetch time is lower than AppleScript in console perf table.
- Both backends return the same reminder data (same lists and counts).

---

## TC-CB-009: Native backend — auto-fallback to AppleScript if helper missing

**Component**: Backend auto-selection
**Feature**: Auto mode falls back to AppleScript when native helper is absent
**Preconditions**: Backend mode = "Auto". Native helper is NOT installed.

**Steps**:
1. Confirm native helper is absent (Settings shows not installed).
2. Set backend mode = "Auto".
3. Load reminders.

**Expected Result**: AppleScript backend is used transparently. Reminders load normally.

**Pass Criteria**:
- Reminders load without error.
- No crash or error message about missing native helper.
- Console (with debug on) confirms AppleScript is being used.

---

## TC-CB-010: Native backend — rescan button detects installed helper

**Component**: Settings, native helper detection
**Feature**: "Re-scan" button refreshes helper detection
**Preconditions**: Native helper has been newly installed (or moved to the correct path).

**Steps**:
1. Open Settings → Apple Reminders.
2. Observe the native helper status (may show "not found").
3. Install/copy the helper binary to the expected location.
4. Click "Re-scan".

**Expected Result**: Settings UI updates to show the helper as detected.

**Pass Criteria**:
- Helper status changes from "not found" to "installed/active" or similar.
- Backend auto-selects native on next load (if mode = Auto).

---

## TC-CB-011: AppleScript timeout handling

**Component**: AppleScript backend, timeout
**Feature**: 30-second timeout prevents indefinite hangs
**Preconditions**: Debug mode on.

**Steps**:
1. Use AppleScript backend.
2. (Simulate slow response if possible, or observe natural slow loads.)
3. If a load takes >30 seconds, observe the result.

**Expected Result**: A timeout error is shown rather than an indefinite hang.

**Pass Criteria**:
- Error state is shown in the UI after ~30 seconds.
- Plugin remains responsive (does not freeze).
- Retry is possible by clicking refresh.

---

## TC-CB-012: Emblem in-memory cache — icons not re-fetched within 5 minutes

**Component**: List appearance, emblem cache
**Feature**: SF Symbol emblems are cached in memory for 5 minutes
**Preconditions**: View loaded with icons visible. Performance measurements on.

**Steps**:
1. Load the view. Note icon load times in console.
2. Trigger a manual refresh (refresh button).
3. Check console for emblem fetch calls.

**Expected Result**: Emblems are NOT re-fetched on the second load (served from in-memory cache).

**Pass Criteria**:
- No AppleScript or native call for emblems occurs within 5 minutes of first fetch.
- Icons still appear correctly after refresh.
- After 5+ minutes, emblems are re-fetched on next load.
