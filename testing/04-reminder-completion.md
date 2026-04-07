# 04 — Reminder Completion & Selection

---

## TC-RC-001: Toggle completion — mark reminder as done

**Component**: Reminder checkbox (`.ar-circle-checkbox`)
**Feature**: Click checkbox to complete a reminder
**Preconditions**: A list with incomplete reminders is selected.

**Steps**:
1. Click the circle checkbox on any incomplete reminder.
2. Observe the reminder row and Apple Reminders app.

**Expected Result**: The reminder is marked complete. It disappears from the list view (since completed reminders are filtered out).

**Pass Criteria**:
- Checkbox animates to filled/checked state momentarily.
- Reminder row fades out or is removed from the list.
- Reopening Apple Reminders shows the reminder as completed.
- List count decrements by 1.

---

## TC-RC-002: Toggle completion — unmark completed reminder

**Component**: Reminder checkbox
**Feature**: Mark a completed reminder as incomplete
**Preconditions**: The "Completed" smart card is selected, showing completed reminders.

**Steps**:
1. Click the "Completed" smart card.
2. Find a completed reminder row.
3. Click its checkbox to unmark it.

**Expected Result**: The reminder moves back to incomplete state.

**Pass Criteria**:
- Reminder disappears from the Completed view.
- Apple Reminders app shows the reminder as incomplete.
- The reminder's original list count increments by 1.

---

## TC-RC-003: Optimistic checkbox — immediate visual feedback

**Component**: Reminder checkbox
**Feature**: Optimistic UI update before backend confirms
**Preconditions**: A list with reminders loaded.

**Steps**:
1. Click a reminder's checkbox quickly.
2. Observe the checkbox before the backend completes.

**Expected Result**: The checkbox visually responds immediately (optimistic update), even before the AppleScript/native call returns.

**Pass Criteria**:
- Checkbox state changes instantly on click (no lag waiting for backend).
- If backend fails, checkbox reverts to previous state (error handling).

---

## TC-RC-004: Single selection — click selects one reminder

**Component**: Reminder row selection
**Feature**: Single click selects one reminder
**Preconditions**: A list with ≥2 reminders loaded.

**Steps**:
1. Click any reminder row (not the checkbox).
2. Observe the row's visual state.

**Expected Result**: The clicked reminder appears selected (highlighted background).

**Pass Criteria**:
- Exactly one reminder row has the selected/active state.
- Selection is visually distinct (background color or border).

---

## TC-RC-005: Multi-selection — Shift+Click for range

**Component**: Reminder row selection
**Feature**: Shift+Click selects a range between last click and current
**Preconditions**: A list with ≥4 reminders loaded.

**Steps**:
1. Click reminder row 1 (first click, no modifier).
2. Hold Shift and click reminder row 4.
3. Observe selection.

**Expected Result**: Reminders 1 through 4 are all selected.

**Pass Criteria**:
- All rows between (and including) the first and Shift-clicked row are highlighted.
- No rows outside the range are selected.

---

## TC-RC-006: Multi-selection — Cmd/Ctrl+Click for toggle

**Component**: Reminder row selection
**Feature**: Cmd/Ctrl+Click toggles individual reminder in/out of selection
**Preconditions**: A list with ≥3 reminders loaded.

**Steps**:
1. Click reminder row 1.
2. Cmd+Click reminder row 3.
3. Cmd+Click reminder row 1 again.
4. Observe selection state.

**Expected Result**:
- After step 2: Rows 1 and 3 selected.
- After step 3: Only row 3 selected.

**Pass Criteria**:
- Selection is additive with Cmd held.
- Re-clicking a selected row with Cmd deselects it.
- Unmodified click clears multi-select and selects only the clicked row.

---

## TC-RC-007: Selection clears on list switch

**Component**: Selection state
**Feature**: Switching lists clears the current selection
**Preconditions**: Multiple lists loaded. At least one reminder selected.

**Steps**:
1. Select a reminder in list A.
2. Click list B in the sidebar.

**Expected Result**: No reminders in list B are pre-selected.

**Pass Criteria**:
- All reminder rows in the new list have no selected state.
- The selection from list A is not persisted.

---

## TC-RC-008: "Full sync" command — refreshes lists from Reminders

**Component**: Command palette
**Feature**: "Full sync — Refresh lists from Reminders" command
**Preconditions**: View open and loaded.

**Steps**:
1. In Apple Reminders app, create a new reminder in any list.
2. Return to Obsidian. Open command palette (Cmd+P).
3. Run "Full sync — Refresh lists from Reminders".
4. Select the list you added the reminder to.

**Expected Result**: The new reminder appears in the plugin after the full sync completes.

**Pass Criteria**:
- New reminder is visible in the content panel after the command completes.
- List count updates to reflect the new reminder.
- Command completes without errors.
