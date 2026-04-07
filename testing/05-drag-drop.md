# 05 — Drag & Drop

---

## TC-DD-001: Drag reminder to note — inline checkbox format

**Component**: Drag & drop, reminder link manager
**Feature**: Drop reminder as `- [ ] name <!-- reminder-id: ... -->`
**Preconditions**: Settings → Default drop format = "Inline checkbox". A test note is open in the editor.

**Steps**:
1. Open the Apple Reminders view alongside a note in the editor.
2. Click and hold a reminder row, then drag it into the note.
3. Release over a line in the note.

**Expected Result**: An inline checkbox is inserted at the drop location.

**Pass Criteria**:
- Inserted text matches the format: `- [ ] <reminder name><!-- reminder-id: <uuid> -->`
- The reminder ID comment is present and contains a valid-looking UUID.
- The checkbox is unchecked (`[ ]`) if the reminder is incomplete.
- Cursor or caret is near the insertion point after drop.

---

## TC-DD-002: Drag reminder to note — embedded card format

**Component**: Drag & drop, reminder link manager
**Feature**: Drop reminder as an `apple-reminder` code block
**Preconditions**: Settings → Default drop format = "Embedded card". Test note open.

**Steps**:
1. Drag a reminder into the editor.

**Expected Result**: An `apple-reminder` code block is inserted.

**Pass Criteria**:
- Inserted block starts with ` ```apple-reminder` and ends with ` ``` `.
- YAML inside the block contains: `id`, `title`, `listName`.
- Due date, priority, and notes fields are present if the reminder has them.
- The block renders visually (not as raw text) if the note is in reading/preview mode.

---

## TC-DD-003: Drag reminder to note — plain text format

**Component**: Drag & drop, reminder link manager
**Feature**: Drop reminder as plain text (reminder name only)
**Preconditions**: Settings → Default drop format = "Plain text". Test note open.

**Steps**:
1. Drag a reminder into the editor.

**Expected Result**: Only the reminder's name is inserted as plain text.

**Pass Criteria**:
- Inserted text is exactly the reminder name. No HTML comments, no code block.
- No `reminder-id` comment appended.

---

## TC-DD-004: Drag reminder — "always ask" format prompts user

**Component**: Drag & drop, format prompt
**Feature**: `always_ask` format mode shows a format picker
**Preconditions**: Settings → Default drop format = "Always ask". Test note open.

**Steps**:
1. Drag a reminder into the editor.

**Expected Result**: A prompt/modal appears asking which format to use.

**Pass Criteria**:
- A dialog or context menu appears offering format options (Inline checkbox, Embedded card, Plain text).
- Selecting a format inserts the reminder in that format.
- Cancelling the prompt inserts nothing.

---

## TC-DD-005: Drag reminder — Alt key forces plain text

**Component**: Drag & drop modifier key
**Feature**: Holding ⌥ (Option/Alt) while dropping inserts plain text regardless of setting
**Preconditions**: Default drop format = "Inline checkbox" (not plain text). Test note open.

**Steps**:
1. Begin dragging a reminder.
2. Hold ⌥ (Alt/Option) key while dropping onto the note.

**Expected Result**: Plain text is inserted despite the default format being inline checkbox.

**Pass Criteria**:
- Inserted text is the reminder name only, no ID comment.
- No code block is created.
- Hint tooltip (if visible during drag) shows the Alt-override option.

---

## TC-DD-006: Drag reminder — insertion line indicator

**Component**: Drag & drop insertion indicator
**Feature**: Visual line shows where the reminder will be inserted
**Preconditions**: Test note open with multiple lines.

**Steps**:
1. Begin dragging a reminder over the open note.
2. Move the cursor between different lines without releasing.
3. Observe the visual indicator in the editor.

**Expected Result**: A horizontal insertion line or indicator appears at the line where the drop will land.

**Pass Criteria**:
- Insertion line moves as you hover over different lines.
- Line accurately predicts the insertion position.
- Line disappears when drag is cancelled (Escape key) or completes.

---

## TC-DD-007: Drag reminder — drop cancelled (Escape)

**Component**: Drag & drop
**Feature**: Pressing Escape cancels the drag
**Preconditions**: Test note open.

**Steps**:
1. Begin dragging a reminder.
2. Press Escape before releasing the mouse.

**Expected Result**: No content is inserted into the note.

**Pass Criteria**:
- Note content is unchanged.
- Insertion line disappears.
- No reminder ID is written to any file.

---

## TC-DD-008: Multi-select drag — multiple reminders dropped together

**Component**: Drag & drop with multi-selection
**Feature**: Dragging a multi-selection inserts all selected reminders
**Preconditions**: ≥3 reminders loaded. Test note open.

**Steps**:
1. Click reminder 1.
2. Cmd+Click reminders 2 and 3 to add them to selection.
3. Drag from any selected row and drop into the note.

**Expected Result**: All 3 selected reminders are inserted at the drop location.

**Pass Criteria**:
- 3 separate lines/blocks are inserted (one per reminder).
- Each line/block contains the correct reminder name and ID (if inline checkbox or embedded card format).
- Order of insertion matches the order they appeared in the list.

---

## TC-DD-009: Drag unselected reminder while others are selected

**Component**: Drag & drop with partial selection
**Feature**: Dragging a non-selected reminder while others are selected drags only that reminder
**Preconditions**: Multi-selection active (reminders A, B selected). Reminder C not selected.

**Steps**:
1. Select reminders A and B (using Cmd+Click).
2. Start dragging reminder C (not in selection).

**Expected Result**: Only reminder C is dragged and inserted on drop.

**Pass Criteria**:
- Only one entry (C) is inserted in the note.
- A and B are not included in the drop.

---

## TC-DD-010: Drag to note — correct list/reminder matching

**Component**: Drag payload
**Feature**: Reminder ID in the drop payload is accurate
**Preconditions**: Test note open. Can inspect note markdown.

**Steps**:
1. Drag a reminder with a known name into the note (inline checkbox format).
2. Open the note's raw markdown (source mode).
3. Note the `reminder-id` comment value.
4. Verify the ID matches the reminder in Apple Reminders (via the native helper or AppleScript logs).

**Expected Result**: The `reminder-id` value corresponds to the correct reminder.

**Pass Criteria**:
- ID is a non-empty string (UUID format).
- Toggling the checkbox in the note later syncs to the correct reminder (verified via TC-LC tests).
