# 07 — Embedded Cards

Embedded cards are rendered code blocks using the `apple-reminder` language tag:

````
```apple-reminder
id: ABC-123
title: Buy groceries
listName: Shopping
dueDate: 2024-03-10
priority: 2
notes: From the organic store
```
````

---

## TC-EC-001: Embedded card — renders in preview/reading mode

**Component**: Embedded card renderer (code block post-processor)
**Feature**: `apple-reminder` code blocks are rendered as visual cards (not raw YAML)
**Preconditions**: A reminder was dragged into a note as "Embedded card". Note is viewed in Preview/Reading mode.

**Steps**:
1. Open the note containing the embedded card in Reading view.

**Expected Result**: The code block is replaced by a rendered card UI element.

**Pass Criteria**:
- Raw YAML is not visible. Instead a styled card is shown.
- The card shows the reminder's title/name.
- The card is not just a plain code block.

---

## TC-EC-002: Embedded card — Markdown style rendering

**Component**: Embedded card renderer
**Feature**: Embedded card style = "Markdown" shows a table-like layout
**Preconditions**: Settings → Embedded card style = "Markdown". Embedded card in a note.

**Steps**:
1. Open the note in Reading mode.

**Expected Result**: The card renders as a Markdown-styled table or structured text element.

**Pass Criteria**:
- Layout uses standard Obsidian Markdown rendering (tables, bold text, etc.).
- Reminder name, list name, due date (if set), priority (if set), and notes (if set) are all visible.

---

## TC-EC-003: Embedded card — Apple style rendering

**Component**: Embedded card renderer
**Feature**: Embedded card style = "Apple" shows an Apple Reminders-inspired card
**Preconditions**: Settings → Embedded card style = "Apple". Embedded card in a note.

**Steps**:
1. Open the note in Reading mode.

**Expected Result**: The card renders with an Apple Reminders-inspired visual style.

**Pass Criteria**:
- Card has distinct Apple-flavored styling (rounded corners, color, icon).
- Title is prominently displayed.
- List name, due date, priority are shown if present.

---

## TC-EC-004: Embedded card — fields present only when set

**Component**: Embedded card renderer
**Feature**: Optional fields (dueDate, priority, notes) only appear when they have values
**Preconditions**: Embedded card for a reminder with no due date, no priority, no notes.

**Steps**:
1. Drop a simple reminder (name only, no due date/priority/notes) as an embedded card.
2. View in Reading mode.

**Expected Result**: Card shows only the name and list name. No empty "Due date:", "Priority:", or "Notes:" labels.

**Pass Criteria**:
- No empty field labels are rendered.
- Card is compact, showing only populated fields.

---

## TC-EC-005: Embedded card — due date field displayed correctly

**Component**: Embedded card renderer
**Feature**: Due date shown in the card
**Preconditions**: Embedded card for a reminder with a due date.

**Steps**:
1. View the card in Reading mode.

**Expected Result**: Due date is shown in a readable format.

**Pass Criteria**:
- Date is human-readable (e.g., "Mar 10, 2024" or relative "Today").
- Date matches the reminder's due date in Apple Reminders.

---

## TC-EC-006: Embedded card — priority shown correctly

**Component**: Embedded card renderer
**Feature**: Priority field shown in the card
**Preconditions**: Embedded card for a reminder with priority ≥ 1.

**Steps**:
1. View the card in Reading mode.

**Expected Result**: Priority is indicated in the card.

**Pass Criteria**:
- Priority level is visible (e.g., "!!!" for high, "!!" for medium, "!" for low).
- No priority indicator is shown for reminders with no priority.

---

## TC-EC-007: Embedded card — orphan state when reminder deleted

**Component**: Embedded card, orphan handling
**Feature**: Card shows orphan indicator when the source reminder is deleted
**Preconditions**: An embedded card in a note with a valid reminder ID.

**Steps**:
1. Delete the corresponding reminder in Apple Reminders.
2. Return to Obsidian and view the note in Reading mode.

**Expected Result**: The embedded card shows an orphaned state (visual indicator that the reminder no longer exists).

**Pass Criteria**:
- An "orphaned" flag or badge is visible on the card.
- Card still renders (not blank or errored).
- YAML in the source code block contains `orphaned: true` or similar marker.

---

## TC-EC-008: Embedded card — source YAML is correct after drag

**Component**: Drag & drop, embedded card YAML generation
**Feature**: Correct YAML is written when a reminder is dropped as an embedded card
**Preconditions**: Test note open. Drop format = "Embedded card".

**Steps**:
1. Drag a reminder with name, due date, priority, and notes into the note.
2. Switch to Source mode in the note.
3. Inspect the raw YAML inside the code block.

**Expected Result**: All fields are accurately captured in the YAML.

**Pass Criteria**:
- `id` field is present and non-empty.
- `title` matches the reminder name.
- `listName` matches the source list.
- `dueDate` matches the reminder's due date (if set).
- `priority` matches the reminder's priority level (0-3).
- `notes` matches the reminder's body text (if set).

---

## TC-EC-009: Embedded card — editing YAML in source mode

**Component**: Embedded card, YAML editing
**Feature**: Modifying YAML in source mode updates card on re-render
**Preconditions**: An embedded card in a note. Note in Source mode.

**Steps**:
1. Open the note in Source mode.
2. Manually change the `title` field in the YAML to a different value.
3. Switch to Reading mode.

**Expected Result**: The rendered card reflects the updated title.

**Pass Criteria**:
- Card shows the new title, not the original.
- No error in rendering the card.

**Notes**: This tests the renderer's dependency on YAML content only (not live data from Reminders for display purposes).
