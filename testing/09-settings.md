# 09 — Settings

All settings are accessible via Settings → Community Plugins → Apple Reminders → (gear icon).

---

## TC-ST-001: Default open mode — sidebar

**Component**: Plugin settings, view opening
**Feature**: `default_open_mode = sidebar` — opens in left sidebar
**Preconditions**: Close the view if open.

**Steps**:
1. Set Default open mode = "Sidebar".
2. Click the ribbon icon.

**Expected Result**: View opens in the left sidebar pane.

**Pass Criteria**:
- View is in a sidebar leaf, not a main editor tab or pop-out window.

---

## TC-ST-002: Default open mode — tab

**Component**: Plugin settings, view opening
**Feature**: `default_open_mode = tab`
**Preconditions**: Close the view if open.

**Steps**:
1. Set Default open mode = "Tab".
2. Click the ribbon icon.

**Expected Result**: View opens as a new editor tab.

**Pass Criteria**:
- A new tab appears in the main editor area with the Apple Reminders view.

---

## TC-ST-003: Default open mode — window

**Component**: Plugin settings, view opening
**Feature**: `default_open_mode = window`
**Preconditions**: Close the view if open.

**Steps**:
1. Set Default open mode = "Window".
2. Click the ribbon icon.

**Expected Result**: View opens in a new pop-out window.

**Pass Criteria**:
- A new Obsidian window appears containing the view.

---

## TC-ST-004: Show list counts — toggle OFF hides all count badges

**Component**: Settings, sidebar display
**Feature**: "Show list counts" toggle
**Preconditions**: View loaded.

**Steps**:
1. Set "Show list counts" = OFF.
2. Observe list rows.

**Expected Result**: No count badges appear on any list row.

**Pass Criteria**:
- `.ar-list-count` elements are not visible or not rendered.
- List rows still show name and icon.

---

## TC-ST-005: Show list counts — toggle ON shows count badges

**Component**: Settings, sidebar display
**Feature**: "Show list counts" = ON
**Preconditions**: View loaded. Lists with ≥1 reminder exist.

**Steps**:
1. Set "Show list counts" = ON.
2. Observe list rows.

**Expected Result**: Count badges appear on list rows with incomplete reminders.

**Pass Criteria**:
- Count number is visible next to each non-empty list.

---

## TC-ST-006: Show list icons — toggle changes icon visibility

**Component**: Settings, list icon
**Feature**: "Show list icons" toggle
**Preconditions**: View loaded.

**Steps**:
1. Set "Show list icons" = ON. Observe icons.
2. Set "Show list icons" = OFF. Observe icons.

**Expected Result**: Icons visible with ON, hidden with OFF.

**Pass Criteria**:
- Icons (colored circles with SF Symbol) are present/absent based on setting.
- Change takes effect without requiring full reload.

---

## TC-ST-007: List icon load mode — eager vs lazy

**Component**: Settings, icon loading strategy
**Feature**: "List icon load mode" (eager / lazy)
**Preconditions**: "Show list icons" = ON.

**Steps**:
1. Set "List icon load mode" = "Eager". Reload view. Observe icons as lists load.
2. Set "List icon load mode" = "Lazy". Reload view. Observe icons as lists load.

**Expected Result**:
- Eager: Icons appear as part of the initial load (may cause slight delay).
- Lazy: Icons appear after lists are rendered (fade in asynchronously).

**Pass Criteria**:
- In Eager mode: Icons are present from the moment list rows first render.
- In Lazy mode: List rows appear first without icons, then icons fade in.

---

## TC-ST-008: Default drop format — each option sets default behavior

**Component**: Settings, drag & drop
**Feature**: "Default drop format" setting
**Preconditions**: Test note open.

**Steps**:
1. Set format to "Inline checkbox". Drag a reminder. Verify inline checkbox is inserted.
2. Set format to "Embedded card". Drag a reminder. Verify code block is inserted.
3. Set format to "Plain text". Drag a reminder. Verify name only is inserted.
4. Set format to "Always ask". Drag a reminder. Verify a prompt appears.

**Expected Result**: Each format setting produces the corresponding output.

**Pass Criteria**: (See TC-DD-001 through TC-DD-004 for specific criteria per format.)

---

## TC-ST-009: Embedded card style — markdown vs apple

**Component**: Settings, embedded card rendering
**Feature**: "Embedded card style" (markdown / apple)

**Steps**:
1. Set style = "Markdown". Drop a reminder as embedded card. View in Reading mode.
2. Set style = "Apple". Drop a reminder as embedded card. View in Reading mode.

**Expected Result**: Cards render with different visual styles depending on the setting.

**Pass Criteria**:
- Markdown style: Card uses table/text layout consistent with Markdown rendering.
- Apple style: Card uses a distinct Apple-inspired design.

---

## TC-ST-010: Sync direction — all three modes

**Component**: Settings, sync direction
**Feature**: Three sync direction options
**Preconditions**: A linked checkbox in a note. A reminder in Apple Reminders.

**Steps**:
1. Set "Bidirectional" → verify both directions work (see TC-LC-001 and TC-LC-002).
2. Set "Obsidian → Reminders" → verify only note→Apple direction works (TC-LC-003).
3. Set "Reminders → Obsidian" → verify only Apple→note direction works (TC-LC-004).

**Pass Criteria**: Each direction setting restricts/allows sync appropriately.

---

## TC-ST-011: When reminder is completed — keep vs remove

**Component**: Settings, completion behavior
**Feature**: "When reminder is completed" (keep / remove)

**Steps**:
1. Set to "Keep". Complete a linked reminder. Verify checkbox stays in note (TC-LC-005).
2. Set to "Remove". Complete a linked reminder. Verify checkbox is removed from note (TC-LC-006).

**Pass Criteria**: Completion behavior matches the setting.

---

## TC-ST-012: Backend mode — auto selects best available backend

**Component**: Settings, backend
**Feature**: `backend_mode = auto`
**Preconditions**: Native helper is installed.

**Steps**:
1. Set backend mode = "Auto".
2. Check the Settings panel — does it indicate the native helper is active?
3. Load reminders and verify they load.

**Expected Result**: The native helper is used when available (faster performance).

**Pass Criteria**:
- Settings panel shows native helper status as "installed/active".
- Reminders load correctly.

---

## TC-ST-013: Backend mode — force AppleScript

**Component**: Settings, backend
**Feature**: `backend_mode = applescript` forces AppleScript regardless of native helper

**Steps**:
1. Set backend mode = "AppleScript".
2. Load reminders.

**Expected Result**: Data loads via AppleScript (slightly slower).

**Pass Criteria**:
- Reminders still load correctly.
- If debug mode is on, console logs confirm AppleScript execution.
- Native helper is not invoked.

---

## TC-ST-014: Debug mode — enables verbose console logging

**Component**: Settings, developer tools
**Feature**: "Debug mode" toggle enables detailed logging

**Steps**:
1. Enable "Debug mode".
2. Open developer console (Cmd+Option+I in Obsidian).
3. Load or refresh reminders in the plugin.

**Expected Result**: Verbose log messages appear in the console from the Apple Reminders plugin.

**Pass Criteria**:
- Log messages are present (labeled with plugin name or AR prefix).
- Logs include operation names, timing info, and data counts.
- Disabling debug mode stops the verbose output.

---

## TC-ST-015: Performance measurements — enables timing tables

**Component**: Settings, developer tools
**Feature**: "Performance measurements" toggle

**Steps**:
1. Enable both "Debug mode" and "Performance measurements".
2. Open the developer console.
3. Trigger a reminder fetch.

**Expected Result**: A color-coded performance table is logged in the console after the fetch.

**Pass Criteria**:
- Console shows a table with step names and durations.
- Rows are color-coded (green = fast, yellow = slow, red = very slow).
- Table appears once per operation, not continuously.

---

## TC-ST-016: Reminders cache setting — Off disables all caching

**Component**: Settings, cache
**Feature**: Cache mode = "Off"
**Preconditions**: View unloaded (restart or reload plugin).

**Steps**:
1. Set cache = "Off".
2. Check if `cache.json` exists in the plugin folder.
3. Load the view and fetch reminders.
4. Check `cache.json` again.

**Expected Result**: No cache file is created or used. Every open fetches live from Reminders.

**Pass Criteria**:
- `cache.json` is absent or empty after loads.
- View always shows a loading state (no instant cache-first paint).

---

## TC-ST-017: Reminders cache setting — Lists caches list metadata

**Component**: Settings, cache
**Feature**: Cache mode = "Lists"

**Steps**:
1. Set cache = "Lists".
2. Load the view. Let it complete.
3. Check plugin folder for `cache.json`.
4. Inspect the file.

**Expected Result**: `cache.json` exists and contains list metadata (names, colors, order). It does NOT contain reminder contents.

**Pass Criteria**:
- `cache.json` has a `lists` array with list names.
- `cache.json` does NOT have a `remindersByListName` field (or it is empty).

---

## TC-ST-018: Reminders cache setting — Full caches reminders

**Component**: Settings, cache
**Feature**: Cache mode = "Full"

**Steps**:
1. Set cache = "Full".
2. Load the view and select a list.
3. Inspect `cache.json`.

**Expected Result**: `cache.json` contains both list metadata AND reminder contents for fetched lists.

**Pass Criteria**:
- `cache.json` has `lists` array.
- `cache.json` has `remindersByListName` containing reminder data for the selected list.
- Warning about unencrypted storage is shown in Settings UI.
