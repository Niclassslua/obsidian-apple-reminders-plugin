# 06 — Linked Checkboxes

Linked checkboxes are inline Markdown task items connected to an Apple Reminder via an ID comment:
```
- [ ] Buy groceries<!-- reminder-id: ABC-123 -->
```

---

## TC-LC-001: Checkbox in note — syncs completion to Apple Reminders (bidirectional)

**Component**: Reminder link manager, inline checkbox sync
**Feature**: Checking a linked checkbox marks the reminder complete in Apple Reminders
**Preconditions**: Settings → Sync direction = "Bidirectional". A reminder has been dragged to a note as inline checkbox.

**Steps**:
1. Open the note containing the linked checkbox.
2. Click the checkbox to check it (e.g., `- [x] Buy groceries<!-- reminder-id: ABC-123 -->`).
3. Open Apple Reminders or the plugin view.

**Expected Result**: The corresponding reminder is marked complete in Apple Reminders.

**Pass Criteria**:
- Apple Reminders app shows the reminder as complete.
- Plugin view shows the reminder removed from its list (if list was loaded).
- Sync completes within a few seconds.

---

## TC-LC-002: Checkbox in note — unchecking syncs to Apple Reminders

**Component**: Reminder link manager, inline checkbox sync
**Feature**: Unchecking a linked checkbox marks the reminder incomplete in Apple Reminders
**Preconditions**: Reminder is currently complete. Linked checkbox is checked (`[x]`). Sync direction = Bidirectional.

**Steps**:
1. Open the note with the checked linked checkbox.
2. Click the checkbox to uncheck it (`[ ]`).
3. Open Apple Reminders.

**Expected Result**: The reminder is marked incomplete in Apple Reminders.

**Pass Criteria**:
- Apple Reminders shows the reminder as not completed.
- Plugin view shows the reminder in its list again (after refresh).

---

## TC-LC-003: Sync direction — Obsidian → Reminders only (note to Apple)

**Component**: Reminder link manager
**Feature**: One-way sync: only note changes flow to Apple Reminders
**Preconditions**: Settings → Sync direction = "Obsidian → Reminders". Linked checkbox in a note.

**Steps**:
1. Mark the reminder complete in Apple Reminders directly.
2. Open the note containing the linked checkbox.
3. Observe the checkbox state.

**Expected Result**: The checkbox in the note does NOT update to reflect the completion made in Apple Reminders (no inbound sync).

**Pass Criteria**:
- Checkbox remains unchecked even though the reminder is done in Apple Reminders.
- Checking the checkbox in the note still syncs completion to Apple Reminders.

---

## TC-LC-004: Sync direction — Reminders → Obsidian only (Apple to note)

**Component**: Reminder link manager
**Feature**: One-way sync: only Apple Reminders changes flow to the note
**Preconditions**: Settings → Sync direction = "Reminders → Obsidian". Linked checkbox in a note.

**Steps**:
1. Mark the reminder complete in Apple Reminders.
2. Open (or focus) the note in Obsidian.
3. Observe the checkbox.

**Expected Result**: The checkbox in the note updates to checked (`[x]`) to reflect the Apple Reminders completion.

**Pass Criteria**:
- Checkbox becomes checked when the note is opened or the file-open event triggers.
- Checking the note's checkbox does NOT sync back to Apple Reminders (read-only direction).

---

## TC-LC-005: Completion behavior — "keep" linked item after reminder is completed

**Component**: Reminder link manager, completion behavior
**Feature**: `when_reminder_completed = keep` — linked checkbox stays in note
**Preconditions**: Settings → When reminder is completed = "Keep". Linked checkbox in a note.

**Steps**:
1. Complete the linked reminder (either via checkbox or Apple Reminders directly).
2. Observe the note content.

**Expected Result**: The linked checkbox line remains in the note even after completion.

**Pass Criteria**:
- `- [x] Reminder name<!-- reminder-id: ... -->` line is still present.
- Line is not deleted or removed by the plugin.

---

## TC-LC-006: Completion behavior — "remove" linked item after reminder is completed

**Component**: Reminder link manager, completion behavior
**Feature**: `when_reminder_completed = remove` — linked checkbox is deleted from note
**Preconditions**: Settings → When reminder is completed = "Remove". Linked checkbox in a note.

**Steps**:
1. Complete the reminder by clicking the linked checkbox in the note.
2. Observe the note content immediately after.

**Expected Result**: The linked checkbox line is removed from the note automatically.

**Pass Criteria**:
- The line is no longer present in the note.
- No empty line or artifact remains where the line was.
- Note content otherwise unchanged.

---

## TC-LC-007: Orphan state — reminder deleted in Apple Reminders

**Component**: Reminder link manager, orphan handling
**Feature**: Linked item is marked as orphaned when the source reminder is deleted
**Preconditions**: A linked checkbox in a note with a valid reminder ID.

**Steps**:
1. In Apple Reminders, delete the reminder that the checkbox links to.
2. Return to Obsidian and open (or focus) the note.
3. Observe the checkbox line.

**Expected Result**: The checkbox is marked as orphaned (modified comment or visual indicator showing the reminder no longer exists).

**Pass Criteria**:
- The `reminder-id` comment is updated or a new marker is added indicating the reminder is orphaned.
- The checkbox remains in the note (not deleted).
- No error or crash occurs.

---

## TC-LC-008: Linked checkbox — file open triggers sync validation

**Component**: Reminder link manager, file-open event
**Feature**: Opening a note re-validates linked checkboxes
**Preconditions**: A note with a linked checkbox. Reminder state has changed since the note was last opened.

**Steps**:
1. Complete a reminder in Apple Reminders (not via the note).
2. Close and reopen the note containing the linked checkbox.
3. Observe the checkbox state.

**Expected Result**: The checkbox reflects the current reminder state after the file is opened (if sync direction allows inbound).

**Pass Criteria**:
- Checkbox is updated without requiring a manual sync action.
- If sync direction is "Reminders → Obsidian" or "Bidirectional", checkbox matches Apple Reminders.

---

## TC-LC-009: Multiple linked checkboxes in one note

**Component**: Reminder link manager
**Feature**: Multiple linked checkboxes in the same file are each handled independently
**Preconditions**: Two or more reminders dragged to the same note as linked checkboxes.

**Steps**:
1. Have a note with 2+ linked checkboxes.
2. Check one checkbox.
3. Leave the other unchecked.

**Expected Result**: Only the checked reminder is marked complete in Apple Reminders. The other remains incomplete.

**Pass Criteria**:
- Each checkbox independently controls its linked reminder.
- No cross-contamination between linked items.
