# 11 — Missing Interactions (Gap Coverage)

Tests in this file cover feature interactions not captured in documents 01–10, plus replacements for corrected tests. See `CORRECTIONS.md` for context.

---

## Smart Cards

### TC-SC-006R: Smart cards are display-only and non-interactive

**Component**: Smart grid (`.ar-smart-grid`)
**Feature**: Smart cards show counts but are NOT clickable
**Preconditions**: View loaded.

**Steps**:
1. Click any smart card (Today, Scheduled, All, Flagged, Completed).
2. Observe whether anything changes in the content panel.

**Expected Result**: Nothing happens. The content panel is unaffected.

**Pass Criteria**:
- No content panel update occurs after clicking a smart card.
- No active/selected visual state appears on the card.
- The sidebar list selection is unchanged.

---

### TC-SC-016: Smart card counts show "–" before data loads

**Component**: Smart grid
**Feature**: Count placeholder while data is pending
**Preconditions**: Reload or restart the plugin.

**Steps**:
1. Open the Apple Reminders view before any data has loaded.
2. Observe the smart card count areas immediately on open.

**Expected Result**: Each smart card shows "–" as a placeholder count, not "0" or empty.

**Pass Criteria**:
- All 5 cards display a dash "–" in the count position.
- Once data loads, the dash is replaced with the actual numeric count.

---

## Status Bar

### TC-SB-001: Status bar item shows 🍎 by default

**Component**: Status bar item
**Feature**: Apple Reminders status bar indicator
**Preconditions**: Plugin enabled.

**Steps**:
1. Observe the bottom-right status bar in Obsidian.

**Expected Result**: A 🍎 emoji is visible in the status bar.

**Pass Criteria**:
- Emoji is present and not replaced by another icon.
- No tooltip or interaction required (purely informational).

---

### TC-SB-002: Status bar shows temporary messages during operations

**Component**: Status bar item
**Feature**: Transient status messages replace the 🍎 during operations
**Preconditions**: Debug mode ON to increase message visibility. Plugin loaded.

**Steps**:
1. Open the view and trigger a data load (or use "Full sync" command).
2. Watch the status bar during the operation.

**Expected Result**: The status bar item briefly shows a message, then reverts to 🍎.

**Pass Criteria**:
- Text changes from 🍎 during a load or sync operation.
- After the operation completes (or after the `disappearIn` duration), the 🍎 emoji returns.

---

## View Header

### TC-VN-012: View header action button — "Open in new window"

**Component**: View header (ItemView action buttons)
**Feature**: "Open in new window" button in the view's header actions
**Preconditions**: View open in sidebar.

**Steps**:
1. Look at the top-right area of the Apple Reminders view for action icons (the view header, not the sidebar header).
2. Click the icon that opens a new window.

**Expected Result**: The view opens in a pop-out window, same as the command palette equivalent.

**Pass Criteria**:
- A new Obsidian window appears with the Apple Reminders view.
- Distinct from the command palette "Open in New Window" command — this button is inside the view itself.

---

### TC-VN-013: Opening view when already open focuses existing instance

**Component**: View activation
**Feature**: Running "Open Apple Reminders" when view already exists
**Preconditions**: View is already open in sidebar.

**Steps**:
1. Open the Apple Reminders view (it's already open and visible).
2. Run "Open Apple Reminders" from the command palette again (sidebar mode).

**Expected Result**: The existing view is focused/revealed. No duplicate view is created.

**Pass Criteria**:
- Only one Apple Reminders view exists in the workspace.
- The view is brought into focus (sidebar reveals/scrolls to it if needed).
- No second instance is opened.

---

## Drag & Drop — Additional

### TC-DD-011: Drag hint tooltip text on reminder rows

**Component**: Reminder rows, drag hint
**Feature**: Tooltip shown on draggable reminder rows describing modifier keys
**Preconditions**: View loaded with reminders.

**Steps**:
1. Hover over a reminder row for a moment without clicking.

**Expected Result**: A tooltip appears describing the drag modifier.

**Pass Criteria**:
- Tooltip text reads: "Drag: with format · ⌥ + Drag: as text" (or equivalent).
- Tooltip disappears when mouse moves away.

---

### TC-DD-012: Drag hint tooltip on list rows

**Component**: List rows, drag hint
**Feature**: List rows are also draggable and show the drag hint tooltip
**Preconditions**: View loaded with lists.

**Steps**:
1. Hover over a list row in the sidebar.

**Expected Result**: The same drag hint tooltip appears on list rows as on reminder rows.

**Pass Criteria**:
- Tooltip appears on list rows.
- List rows can be initiated for drag (they carry a drag payload with the list's reminders if the list is selected).

---

### TC-DD-013: Action notice after drop — shows format confirmation and undo

**Component**: Drop action notice
**Feature**: After a successful drop, an action notice appears with two buttons
**Preconditions**: A linked checkbox was dropped into a note.

**Steps**:
1. Drag a reminder into a note (inline checkbox format).
2. Observe the action notice that appears.

**Expected Result**: A notice appears confirming the insertion format with two action buttons.

**Pass Criteria**:
- Notice text says "Inserted as synced checkbox" (or equivalent for the chosen format).
- A button labeled "Insert as Plain Text" is present.
- A button labeled "Undo" is present.
- Clicking "Undo" removes the inserted content.
- Clicking "Insert as Plain Text" replaces the inserted content with plain text.

---

### TC-DD-014: Action notice — "Insert as Plain Text" converts to plain text

**Component**: Drop action notice
**Feature**: Converting a just-dropped inline checkbox to plain text
**Preconditions**: A reminder was dropped as an inline checkbox. Action notice is visible.

**Steps**:
1. Drop a reminder as inline checkbox.
2. Click "Insert as Plain Text" in the action notice.

**Expected Result**: The inserted checkbox line is replaced by just the reminder name.

**Pass Criteria**:
- The `- [ ] name<!-- reminder-id: ... -->` line is replaced by just the reminder name.
- No checkbox syntax or reminder ID comment remains.

---

### TC-DD-015: Dropping reminder in Reading/Preview mode is rejected

**Component**: Drop handler, reading mode
**Feature**: Drops onto preview mode are not accepted
**Preconditions**: A note is open in Reading mode (not editing mode).

**Steps**:
1. Open a note in Reading mode.
2. Drag a reminder from the plugin and drop it onto the reading mode content.

**Expected Result**: The drop is rejected and a toast/notice explains that drag & drop requires editing mode.

**Pass Criteria**:
- No content is inserted into the note.
- A brief toast message appears: "Drag & Drop is only available in Editing Mode." (or similar).
- The cursor shows a not-allowed indicator during the drag over preview.

---

### TC-DD-016: Drop inside a code fence or table is rejected

**Component**: Drop handler, position validation
**Feature**: Drops inside fenced code blocks or markdown tables are not accepted
**Preconditions**: A note with a fenced code block and a table. Note is in editing mode.

**Steps**:
1. Drag a reminder and hover over a line inside a fenced code block (between ``` markers).
2. Drop the reminder there.
3. Repeat, hovering over a table cell.

**Expected Result**: Drops are rejected in both locations. No content is inserted.

**Pass Criteria**:
- No reminder text is inserted inside the code fence.
- No reminder text is inserted inside the table.
- No error is thrown; the drag simply has no effect.

---

### TC-DD-017: Drop insertion handles leading and trailing newlines automatically

**Component**: Drop handler, insertion formatting
**Feature**: The plugin adds line breaks when dropping mid-line or at line end
**Preconditions**: A note with content on multiple lines. Editing mode.

**Steps**:
1. Place the cursor mid-way through a line (e.g., after "Hello" in "Hello World").
2. Drop a reminder at that cursor position.
3. Inspect the inserted content.

**Expected Result**: A newline is inserted before the reminder text (since the cursor was mid-line), and one after if needed.

**Pass Criteria**:
- "Hello" and the inserted reminder content are on separate lines.
- "World" is on a separate line after the insertion.
- No words are concatenated with the reminder name.

---

## Linked Checkboxes — Additional

### TC-LC-010: Orphan prompt buttons — "Keep as Text"

**Component**: Orphan action notice
**Feature**: "Keep as Text" button strips the reminder ID but keeps the text
**Preconditions**: A linked checkbox whose reminder was deleted. The note has been opened (triggering the orphan prompt).

**Steps**:
1. Open a note with a linked checkbox for a deleted reminder.
2. The orphan action notice appears.
3. Click "Keep as Text".

**Expected Result**: The checkbox line remains in the note but the `<!-- reminder-id: ... -->` comment is stripped.

**Pass Criteria**:
- The line reads `- [ ] Reminder name` (or `- [x]`) — no ID comment.
- Note content is otherwise unchanged.
- The orphan prompt does not reappear on next file open.

---

### TC-LC-011: Orphan prompt buttons — "Remove"

**Component**: Orphan action notice
**Feature**: "Remove" button deletes orphaned linked items
**Preconditions**: A linked checkbox whose reminder was deleted. Orphan prompt visible.

**Steps**:
1. Open a note with a linked checkbox for a deleted reminder.
2. Click "Remove" in the orphan prompt.

**Expected Result**: The checkbox line is completely removed from the note.

**Pass Criteria**:
- The `- [ ] Reminder name<!-- reminder-id: ... -->` line no longer exists in the note.
- No blank line artifact remains.

---

### TC-LC-012: Orphan prompt shown only once per file per session

**Component**: Orphan prompt, session state
**Feature**: Orphan prompt appears once per file, not on every open
**Preconditions**: A note with an orphaned linked checkbox.

**Steps**:
1. Open the note. Observe the orphan prompt. Do NOT click any button — let the notice expire or dismiss it.
2. Close the note.
3. Reopen the same note in the same session (without restarting Obsidian).

**Expected Result**: The orphan prompt does NOT appear on the second open.

**Pass Criteria**:
- Prompt appears only on the first open per session.
- Second open shows no orphan-related notice.
- After Obsidian restart (new session), the prompt appears again on first open.

---

## Embedded Cards — Additional

### TC-EC-010: Embedded card toggle checkbox — marks reminder complete

**Component**: Embedded card UI, toggle interaction
**Feature**: The checkbox inside a rendered embedded card toggles completion
**Preconditions**: An embedded card in a note open in Reading mode.

**Steps**:
1. Open a note with an embedded card in Reading mode.
2. Click the checkbox inside the rendered card.

**Expected Result**: The reminder is marked complete in Apple Reminders.

**Pass Criteria**:
- Checkbox changes to checked state visually.
- Apple Reminders shows the reminder as complete.
- If `completedReminderBehavior = 'remove'`, the card block is removed from the note.

---

### TC-EC-011: Embedded card Refresh button — re-fetches current state

**Component**: Embedded card UI, refresh button
**Feature**: The Refresh button inside the card re-reads the reminder's current state
**Preconditions**: An embedded card in Reading mode. Reminder state has changed in Apple Reminders since the card was rendered.

**Steps**:
1. Change the reminder's state in Apple Reminders (e.g., change its due date or mark complete).
2. In the note, click the Refresh button on the embedded card.

**Expected Result**: The card re-renders to reflect the current state from Apple Reminders.

**Pass Criteria**:
- Updated due date, priority, or completion status is shown in the card after clicking Refresh.
- No full page reload is needed.

---

### TC-EC-012: Embedded card with missing `id` field shows error

**Component**: Embedded card renderer
**Feature**: Error state when `id` YAML field is absent
**Preconditions**: A note with a manually written `apple-reminder` code block that has no `id` field.

**Steps**:
1. Write the following in a note:
   ````
   ```apple-reminder
   title: Missing ID card
   listName: Shopping
   ```
   ````
2. View the note in Reading mode.

**Expected Result**: The code block renders an error message, not a functional card.

**Pass Criteria**:
- Card shows an error message (e.g., "Invalid apple-reminder block: missing id." or similar).
- No crash or blank space.
- Other cards in the same note are unaffected.

---

### TC-EC-013: Embedded card renders in Live Preview mode

**Component**: Embedded card renderer, live preview
**Feature**: Cards render in Live Preview (editing) mode, not just Reading mode
**Preconditions**: An embedded card in a note. Note is in Live Preview mode (default editing mode).

**Steps**:
1. Open a note with an embedded card in the default editing view (Live Preview).
2. Move the cursor away from the code block line.

**Expected Result**: The code block is rendered as a visual card in Live Preview mode.

**Pass Criteria**:
- Card renders visually when cursor is not inside the block.
- Clicking on the card in Live Preview enters the source editing state.
- Card re-renders when cursor moves back out.

---

## Settings — Additional

### TC-ST-019: List metadata refresh mode — "on_refresh"

**Component**: Settings, list metadata refresh
**Feature**: `listRefreshMode = 'on_refresh'` re-fetches list metadata on every manual refresh and auto-refresh cycle
**Preconditions**: Settings → When to re-fetch list metadata = "On refresh". Auto-refresh enabled.

**Steps**:
1. Set the option to "On refresh".
2. In Apple Reminders, rename a list.
3. Either wait for the auto-refresh interval, or click the manual refresh button.

**Expected Result**: The renamed list appears in the sidebar without requiring a full sync.

**Pass Criteria**:
- List name updates in the sidebar after the next refresh cycle.
- Does not require the "Full sync" command.

---

### TC-ST-020: List metadata refresh mode — "full_sync_only"

**Component**: Settings, list metadata refresh
**Feature**: `listRefreshMode = 'full_sync_only'` — list metadata only refreshes on full sync command
**Preconditions**: Settings → When to re-fetch list metadata = "Full sync only".

**Steps**:
1. In Apple Reminders, rename a list.
2. Click the manual refresh button (↻) in the sidebar.
3. Observe the list name.
4. Run the "Full sync" command from the command palette.
5. Observe the list name again.

**Expected Result**:
- After step 2: List name is NOT updated (only reminder counts refresh).
- After step 4: List name IS updated.

**Pass Criteria**:
- Manual refresh does not trigger list metadata re-fetch in this mode.
- Only the "Full sync" command triggers the metadata update.

---

### TC-ST-021: List metadata refresh mode — "interval" with timer

**Component**: Settings, list metadata refresh interval
**Feature**: `listRefreshMode = 'interval'` refreshes list metadata on a separate timer
**Preconditions**: Settings → When to re-fetch list metadata = "Interval". List metadata refresh interval set to 5 minutes (minimum).

**Steps**:
1. Configure the option and set interval to 5 minutes.
2. In Apple Reminders, rename a list.
3. Wait approximately 5 minutes without using manual refresh or full sync.

**Expected Result**: The renamed list appears in the sidebar automatically after the interval elapses.

**Pass Criteria**:
- List name updates without any user action within ~5 minutes.
- The list metadata interval control (slider) is visible in Settings only when "Interval" mode is selected.

---

### TC-ST-022: "Run full sync now" button in Settings

**Component**: Settings tab, full sync button
**Feature**: Full sync can be triggered from the Settings tab
**Preconditions**: Settings tab open.

**Steps**:
1. Open Settings → Apple Reminders.
2. Find the "Run full sync now" button (labeled "Full sync").
3. Click it.

**Expected Result**: Full sync starts. A notice appears: "Full sync started."

**Pass Criteria**:
- Notice "Full sync started." appears (or equivalent confirmation).
- Lists and reminders update in the view after the sync completes.
- Equivalent to running the command palette "Full sync" command.

---

### TC-ST-023: Remove native helper — confirmation dialog and success flow

**Component**: Settings, native helper removal
**Feature**: "Remove helper from this vault" or "Remove helper from this device" button
**Preconditions**: Native helper is installed. Settings → Integration Backend shows the helper as installed.

**Steps**:
1. Open Settings → Apple Reminders → Integration Backend.
2. Click "Remove helper from this vault" (or device, if applicable).
3. Read the confirmation dialog.
4. Click Confirm.

**Expected Result**: Helper is removed. Backend falls back to AppleScript.

**Pass Criteria**:
- Confirmation dialog text warns: "The plugin will fall back to AppleScript until you reinstall the helper." (or similar).
- After confirmation: a notice appears (e.g., "Native helper removed. Backend switched to AppleScript.").
- Settings UI updates to show helper as "Not installed".
- Next data fetch uses AppleScript.

---

### TC-ST-024: Remove native helper — cancel does not remove

**Component**: Settings, native helper removal
**Feature**: Cancelling the remove confirmation dialog leaves helper intact
**Preconditions**: Native helper installed. Confirmation dialog open (step 2 above).

**Steps**:
1. Click the remove helper button.
2. Click Cancel in the confirmation dialog.

**Expected Result**: Helper remains installed. No change to backend mode.

**Pass Criteria**:
- Settings still shows helper as "Installed".
- Backend continues to use native helper (or auto mode with native active).

---

### TC-ST-025: Full cache confirmation dialog warning

**Component**: Settings, cache mode
**Feature**: Warning dialog when switching to "Full" cache mode
**Preconditions**: Cache mode is currently "Off" or "Lists".

**Steps**:
1. In Settings, change Reminders cache to "Full".

**Expected Result**: A confirmation dialog appears warning about unencrypted storage.

**Pass Criteria**:
- Dialog warns that "reminder titles, notes, dates, and flags" will be stored unencrypted in the vault.
- Confirming sets cache mode to "Full".
- Declining reverts the dropdown to the previous value.

---

### TC-ST-026: Per-list priority color mode override

**Component**: Settings, priority color mode per list
**Feature**: `priorityColorModeByList` allows overriding priority color mode for individual lists
**Preconditions**: Two lists exist. Global setting = "Preset". One list has been overridden to "Accent" (if UI exists for this) or this is tested by directly editing the data file.

**Steps**:
1. (If exposed in UI) Set a specific list's priority color mode to "Accent" while global is "Preset".
2. Load both lists and observe priority badge colors.

**Expected Result**: The list with the override uses accent color for priority badges. The other list uses preset colors.

**Pass Criteria**:
- Different priority badge colors on different lists when override is configured.
- Override does not affect lists without the override.

**Notes**: This may not yet have a UI in the settings tab. If the setting is only accessible via `data.json` editing, note this limitation.

---

## Calm Sync Mode — Correction

### TC-SM-001R: Calm mode — reminders don't auto-refresh, but counts may update

**Component**: Auto-refresh, sync mode (REPLACEMENT for TC-SM-001)
**Feature**: `sync_mode = calm` suppresses reminder auto-refresh but allows periodic count syncing
**Preconditions**: Settings → Sync mode = "Calm". View open with a list selected.

**Steps**:
1. Set sync mode to "Calm".
2. Open the view and select a list.
3. In Apple Reminders, add a new reminder to the selected list.
4. Wait 2+ minutes without any interaction.
5. Check (a) the content panel reminder rows and (b) the list count badge.

**Expected Result**:
- (a) The new reminder does NOT appear in the content panel.
- (b) The count badge MAY update after ~120 seconds (count sync runs in calm mode even without reminder refresh).

**Pass Criteria**:
- Reminder rows are not updated automatically (new reminder is absent from content panel).
- List count badge may increment without manual action — this is correct and expected behavior.
- Manual refresh (refresh button) shows the new reminder in the content panel.

---

## Sync — Additional

### TC-SM-010: Calm mode count sync interval

**Component**: Auto-refresh, calm mode count sync
**Feature**: Counts update every 120 seconds even in calm mode
**Preconditions**: Sync mode = "Calm". A list is selected.

**Steps**:
1. In Apple Reminders, complete one reminder from the selected list.
2. In Obsidian, do nothing for ~130 seconds.
3. Observe the list count badge in the sidebar.

**Expected Result**: The count badge decrements by 1 (reflecting the completed reminder) without any manual action.

**Pass Criteria**:
- Count updates within ~130 seconds.
- No reminder rows refresh (content panel is unchanged).
- Demonstrates that calm mode is "calm" about reminders, not completely inert.

---

## Embedded Card in Apple Style — Refresh button variant

### TC-EC-014: Apple-style card Refresh button icon

**Component**: Embedded card, Apple style
**Feature**: Apple-style cards have a circular refresh icon button
**Preconditions**: Settings → Embedded card style = "Apple". Card in a note open in Reading mode.

**Steps**:
1. View an Apple-style embedded card in Reading mode.
2. Locate the refresh icon (should be visible in the card header area).
3. Click it.

**Expected Result**: Card re-fetches reminder state and re-renders.

**Pass Criteria**:
- A refresh/reload icon is visible on the Apple-style card.
- Clicking it updates the card without reloading the page.
- Distinct from the Markdown-style card's "Refresh" text button (TC-EC-011).
