# 02 — Sidebar & Smart Cards

---

## TC-SC-001: Smart card — Today count

**Component**: Smart grid (`.ar-smart-grid`)
**Feature**: "Today" card shows count of reminders due today
**Preconditions**: At least one reminder in Apple Reminders with a due date of today.

**Steps**:
1. Open the Apple Reminders view and wait for data to load.
2. Locate the "Today" smart card in the sidebar.

**Expected Result**: The "Today" card displays a count ≥ 1.

**Pass Criteria**:
- Count number matches the number of reminders due today across all lists.
- Card icon is a calendar or sun icon (blue).
- Label reads "Today".

---

## TC-SC-002: Smart card — Scheduled count

**Component**: Smart grid
**Feature**: "Scheduled" card shows count of reminders with any future due date
**Preconditions**: At least one reminder with a future due date.

**Steps**:
1. Load the view.
2. Observe the "Scheduled" smart card.

**Expected Result**: Count reflects reminders with any due date (today or future).

**Pass Criteria**:
- Count is ≥ the "Today" count.
- Label reads "Scheduled".
- Icon is appropriate (calendar with lines, etc.).

---

## TC-SC-003: Smart card — All count

**Component**: Smart grid
**Feature**: "All" card shows total incomplete reminders
**Preconditions**: Multiple lists with reminders.

**Steps**:
1. Load the view.
2. Observe the "All" smart card.

**Expected Result**: Count equals the sum of all incomplete reminders across all lists.

**Pass Criteria**:
- Count is ≥ all other card counts individually.
- Label reads "All".

---

## TC-SC-004: Smart card — Flagged count

**Component**: Smart grid
**Feature**: "Flagged" card shows count of flagged reminders
**Preconditions**: At least one reminder is flagged in Apple Reminders.

**Steps**:
1. Load the view.
2. Observe the "Flagged" smart card.

**Expected Result**: Count matches the number of flagged (starred) incomplete reminders.

**Pass Criteria**:
- Count ≥ 1.
- Label reads "Flagged".
- Icon is a flag icon (orange).

---

## TC-SC-005: Smart card — Completed count

**Component**: Smart grid
**Feature**: "Completed" card shows count of completed reminders
**Preconditions**: At least one reminder is marked complete in Apple Reminders.

**Steps**:
1. Load the view.
2. Observe the "Completed" smart card.

**Expected Result**: Count matches the total number of completed reminders.

**Pass Criteria**:
- Count ≥ 1.
- Label reads "Completed".

---

## TC-SC-006: Smart card click — selects filtered view

**Component**: Smart cards
**Feature**: Clicking a smart card filters the content panel
**Preconditions**: View loaded with reminders.

**Steps**:
1. Click the "Today" smart card.
2. Observe the content panel.

**Expected Result**: Content panel shows only reminders due today, across all lists.

**Pass Criteria**:
- Content header title reflects the smart list name ("Today").
- All shown reminders have a due date of today.
- Reminders from multiple lists may appear together.

---

## TC-SC-007: Smart card — visual active state

**Component**: Smart cards
**Feature**: Active (selected) smart card is visually distinct
**Preconditions**: View loaded.

**Steps**:
1. Click a smart card.
2. Observe the card's appearance.
3. Click a different smart card.

**Expected Result**: The clicked card appears highlighted/selected. When another card is clicked, the highlight moves.

**Pass Criteria**:
- Active card has a distinct background or border (`.ar-smart-card` active class).
- Only one card is active at a time.
- Switching between cards updates the active state instantly.

---

## TC-SC-008: List rows — name, icon, and count displayed

**Component**: List rows (`.ar-list-row`)
**Feature**: Each list shows its name, icon, and reminder count
**Preconditions**: Settings: "Show list icons" = ON, "Show list counts" = ON. Lists loaded.

**Steps**:
1. Load the view.
2. Examine the list rows in the sidebar.

**Expected Result**: Each list row shows the list's icon (colored circle with symbol), name, and a count badge.

**Pass Criteria**:
- Icon is colored (matches the list's Apple color, e.g., red, blue, green).
- Name matches the list name in Apple Reminders.
- Count badge shows the number of incomplete reminders.
- Count badge is absent for lists with 0 reminders (if "Show zero counts" = OFF).

---

## TC-SC-009: List rows — icon hidden when setting off

**Component**: List row icon
**Feature**: "Show list icons" toggle hides icons
**Preconditions**: View loaded.

**Steps**:
1. Open Settings → Apple Reminders → set "Show list icons" to OFF.
2. Return to the view.

**Expected Result**: List rows show no icon. Name is the leftmost visible element.

**Pass Criteria**:
- `.ar-list-icon` elements are not rendered or are hidden.
- List names are still readable and aligned.

---

## TC-SC-010: List rows — zero count hidden when setting off

**Component**: List row count badge
**Feature**: "Show zero counts" toggle
**Preconditions**: At least one list with 0 reminders. "Show list counts" = ON.

**Steps**:
1. Set "Show zero counts" = OFF.
2. Load view.

**Expected Result**: Lists with 0 reminders show no count badge. Lists with ≥1 reminders show the count.

**Pass Criteria**:
- No "0" badge appears next to any list.
- Lists with reminders still show their count correctly.

---

## TC-SC-011: List rows — zero count shown when setting on

**Component**: List row count badge
**Feature**: "Show zero counts" = ON
**Preconditions**: At least one list with 0 reminders.

**Steps**:
1. Set "Show zero counts" = ON.
2. Load view.

**Expected Result**: All lists show a count badge, including those with 0.

**Pass Criteria**:
- Lists with 0 reminders show a "0" badge.

---

## TC-SC-012: List row — sync indicator shown during fetch

**Component**: List row sync indicator (`.ar-list-sync-indicator`)
**Feature**: Spinner appears while reminders are loading
**Preconditions**: View loaded.

**Steps**:
1. Click a list row to load its reminders.
2. Observe the list row immediately after clicking.

**Expected Result**: A small spinner appears on the list row while its reminders are being fetched.

**Pass Criteria**:
- Spinner is visible on the row during the fetch.
- Spinner disappears once reminders are rendered.
- Spinner does not persist indefinitely.

---

## TC-SC-013: List row — active state highlight

**Component**: List row selection
**Feature**: Selected list is visually highlighted
**Preconditions**: View loaded.

**Steps**:
1. Click list A. Observe its appearance.
2. Click list B. Observe both.

**Expected Result**: The active list row has a highlighted background. Clicking another list moves the highlight.

**Pass Criteria**:
- Only one list row has the active state at a time.
- Active state is visible (background color change or border).

---

## TC-SC-014: Refresh button triggers re-fetch

**Component**: Lists header refresh button
**Feature**: Manual refresh of list metadata and counts
**Preconditions**: View loaded.

**Steps**:
1. In the lists header section, click the refresh (↻) button.
2. Observe the sidebar.

**Expected Result**: Lists refresh — counts and list order update to reflect current state in Apple Reminders.

**Pass Criteria**:
- Refresh button shows a loading state briefly (spinner or active state).
- List counts update to reflect current state.
- No error is shown if Reminders is accessible.

---

## TC-SC-015: List icon style — regular vs bold

**Component**: List icon rendering
**Feature**: "List icon style" setting (regular / bold)
**Preconditions**: "Show list icons" = ON.

**Steps**:
1. Set "List icon style" to "Regular". Load view and observe icons.
2. Set "List icon style" to "Bold". Reload view and observe icons.

**Expected Result**: Icons visually change weight between regular and bold SF Symbol variants.

**Pass Criteria**:
- Icons appear lighter/thinner in Regular mode.
- Icons appear heavier/thicker in Bold mode.
- Color remains the same between modes.
