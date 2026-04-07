# 03 — Reminder Display

---

## TC-RD-001: Reminder row — name renders correctly

**Component**: Reminder row (`.ar-apple-reminder-row`)
**Feature**: Reminder name is displayed
**Preconditions**: A list with named reminders is selected.

**Steps**:
1. Select any list in the sidebar.
2. Observe the reminder rows in the content panel.

**Expected Result**: Each reminder row shows the reminder's exact name as it appears in Apple Reminders.

**Pass Criteria**:
- Text content of `.ar-reminder-info` matches the reminder name in Apple Reminders.
- Names with special characters (apostrophes, emoji, long strings) render without corruption.
- Line wrapping occurs for long names rather than overflow.

---

## TC-RD-002: Reminder row — notes displayed below name

**Component**: Reminder row notes
**Feature**: Notes (body) of a reminder are shown below the title
**Preconditions**: At least one reminder has a notes/body field set.

**Steps**:
1. Select a list containing a reminder with notes.
2. Observe that reminder's row.

**Expected Result**: Notes appear below the reminder name in a smaller/muted style.

**Pass Criteria**:
- Notes text is visible below the name.
- Notes are styled differently from the name (smaller font or muted color).
- Reminders without notes show no notes area.

---

## TC-RD-003: Reminder row — due date displayed with clock icon

**Component**: Reminder row due date
**Feature**: Due date is shown with a clock icon
**Preconditions**: At least one reminder has a due date set.

**Steps**:
1. Select a list with a reminder that has a due date.
2. Observe the due date area of that reminder row.

**Expected Result**: A clock icon and human-readable due date are shown below the name.

**Pass Criteria**:
- Clock icon is visible to the left of the date.
- Date format is readable (e.g., "Today", "Mar 10", or full date).
- Reminders without due dates show no date area.

---

## TC-RD-004: Reminder row — priority badge absent when no priority

**Component**: Reminder row priority badge
**Feature**: Priority badge only shown when priority > 0
**Preconditions**: A reminder with no priority (None) is in the list.

**Steps**:
1. Select a list. Find a reminder with priority "None" in Apple Reminders.
2. Observe its row.

**Expected Result**: No priority badge appears on that reminder row.

**Pass Criteria**:
- No "!" badge element is rendered next to the name.

---

## TC-RD-005: Reminder row — priority badge level 1 (low)

**Component**: Reminder row priority badge
**Feature**: Low priority = 1 exclamation mark
**Preconditions**: At least one reminder set to Low priority in Apple Reminders.

**Steps**:
1. In Apple Reminders, create or find a reminder with Low priority.
2. Load that list in the plugin view.
3. Observe the reminder row.

**Expected Result**: A badge with one "!" appears.

**Pass Criteria**:
- Badge shows exactly one exclamation mark.
- Badge is colored (preset color scheme or accent color per setting).

---

## TC-RD-006: Reminder row — priority badge level 2 (medium)

**Component**: Reminder row priority badge
**Feature**: Medium priority = 2 exclamation marks
**Preconditions**: At least one reminder with Medium priority.

**Steps**:
1. Find/create a reminder with Medium priority. Load its list.
2. Observe the reminder row.

**Expected Result**: Badge shows "!!" (two exclamation marks).

**Pass Criteria**:
- Badge shows exactly two exclamation marks.

---

## TC-RD-007: Reminder row — priority badge level 3 (high)

**Component**: Reminder row priority badge
**Feature**: High priority = 3 exclamation marks
**Preconditions**: At least one reminder with High priority.

**Steps**:
1. Find/create a reminder with High priority. Load its list.
2. Observe the reminder row.

**Expected Result**: Badge shows "!!!" (three exclamation marks).

**Pass Criteria**:
- Badge shows exactly three exclamation marks.

---

## TC-RD-008: Priority color mode — preset colors

**Component**: Priority badge colors
**Feature**: "Default priority color mode = preset"
**Preconditions**: Settings → Default priority color mode = Preset.

**Steps**:
1. Load a list with reminders of different priorities.
2. Observe the badge colors.

**Expected Result**: Badges use fixed preset colors (e.g., blue/yellow/red for low/medium/high).

**Pass Criteria**:
- Badge colors are distinct per priority level.
- Colors do not match Obsidian's accent color.

---

## TC-RD-009: Priority color mode — accent color

**Component**: Priority badge colors
**Feature**: "Default priority color mode = accent"
**Preconditions**: Settings → Default priority color mode = Accent.

**Steps**:
1. Load a list with reminders of any priority.
2. Observe the badge colors.

**Expected Result**: Priority badges use Obsidian's current accent color.

**Pass Criteria**:
- Badge color matches the accent color set in Obsidian Appearance settings.
- All priority levels use the same accent color (intensity may vary).

---

## TC-RD-010: Empty state — no reminders in list

**Component**: Content panel empty state (`.ar-apple-empty`)
**Feature**: Empty state shown when list has 0 reminders
**Preconditions**: A list in Apple Reminders that has no incomplete reminders.

**Steps**:
1. Select an empty list in the sidebar.

**Expected Result**: The content panel shows an empty state message instead of reminder rows.

**Pass Criteria**:
- A checkmark or illustration icon is visible.
- Text reads "No reminders" or similar.
- No reminder rows are rendered.

---

## TC-RD-011: Content header — title and count match selected list

**Component**: Content header (`.ar-content-header`)
**Feature**: Header title and count reflect the active list
**Preconditions**: View loaded.

**Steps**:
1. Click list A. Observe the header.
2. Click list B. Observe the header.

**Expected Result**: Header title and count update to reflect the selected list each time.

**Pass Criteria**:
- Title matches the list name exactly.
- Count matches the number of reminders shown in the panel.
- Title and count are colored using the list's color.

---

## TC-RD-012: Content header sync indicator during load

**Component**: Content header sync indicator (`.ar-header-sync-indicator`)
**Feature**: Mini spinner in header during reminder fetch
**Preconditions**: View loaded.

**Steps**:
1. Click a list and observe the header area immediately.

**Expected Result**: A small spinner appears in the header while reminders are loading.

**Pass Criteria**:
- Spinner appears as soon as the list is clicked.
- Spinner disappears once reminders render.
- Spinner does not linger after data arrives.

---

## TC-RD-013: Error state — permission error message

**Component**: Content panel error state
**Feature**: Permission error displayed when Obsidian lacks Reminders access
**Preconditions**: Revoke Reminders permission for Obsidian in System Settings → Privacy & Security → Reminders.

**Steps**:
1. Revoke permission.
2. Reload the plugin or trigger a data fetch.
3. Observe the content panel.

**Expected Result**: A clear error message is displayed explaining the permission issue.

**Pass Criteria**:
- Error message contains text about permission or access.
- Directions point to System Settings → Privacy & Security → Reminders.
- No crash or blank view.
- Re-granting permission and refreshing restores normal function.

---

## TC-RD-014: Reminder row — completed reminder does not appear in standard list view

**Component**: Reminder filtering
**Feature**: Completed reminders excluded from list views
**Preconditions**: A list with both complete and incomplete reminders.

**Steps**:
1. In Apple Reminders, complete one reminder in a list.
2. Load that list in the plugin.

**Expected Result**: The completed reminder is NOT shown in the list view (only the "Completed" smart card shows it).

**Pass Criteria**:
- Completed reminder row is absent from the content panel for its list.
- The list count reflects only incomplete reminders.
- The "Completed" smart card count increases by 1.
