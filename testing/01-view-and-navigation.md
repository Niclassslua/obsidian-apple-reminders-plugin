# 01 — View & Navigation

---

## TC-VN-001: Open view via ribbon icon

**Component**: Ribbon icon
**Feature**: Opens the Apple Reminders view
**Preconditions**: Plugin enabled. View not currently open.

**Steps**:
1. Locate the 🍎 icon in the left ribbon.
2. Click it once.

**Expected Result**: The Apple Reminders view opens in the sidebar (or default mode configured in settings).

**Pass Criteria**:
- View becomes visible without errors.
- Sidebar shows list of Reminder lists.
- No console errors related to the view opening.

---

## TC-VN-002: Open view via command palette — sidebar mode

**Component**: Command palette
**Feature**: "Open Apple Reminders" command
**Preconditions**: Plugin enabled. View not open.

**Steps**:
1. Open command palette (Cmd+P).
2. Search "Open Apple Reminders".
3. Select the command (not the tab or window variant).

**Expected Result**: View opens in the left sidebar pane.

**Pass Criteria**:
- View renders in the sidebar leaf, not a new tab or window.
- Sidebar content (lists + smart cards) is visible.

---

## TC-VN-003: Open view via command palette — new tab

**Component**: Command palette
**Feature**: "Open Apple Reminders in New Tab" command
**Preconditions**: Plugin enabled.

**Steps**:
1. Open command palette (Cmd+P).
2. Search and select "Open Apple Reminders in New Tab".

**Expected Result**: View opens in a new editor tab.

**Pass Criteria**:
- A new tab is created in the main editor area.
- Tab shows the Apple Reminders view with full layout.
- View is not in sidebar mode.

---

## TC-VN-004: Open view via command palette — new window

**Component**: Command palette
**Feature**: "Open Apple Reminders in New Window" command
**Preconditions**: Plugin enabled.

**Steps**:
1. Open command palette (Cmd+P).
2. Search and select "Open Apple Reminders in New Window".

**Expected Result**: View opens in a separate Obsidian pop-out window.

**Pass Criteria**:
- A new Obsidian window appears.
- The Apple Reminders view is shown full-size inside it.
- Window is independent and can be moved/resized.

---

## TC-VN-005: Startup behavior — immediate

**Component**: Plugin startup
**Feature**: `startup_behavior = immediate`
**Preconditions**: Settings → Startup behavior set to "Immediate". Plugin is loaded (restart Obsidian or reload plugin).

**Steps**:
1. Restart Obsidian or disable then re-enable the plugin.
2. Open the Apple Reminders view immediately after Obsidian loads.

**Expected Result**: Lists begin loading without any user action required.

**Pass Criteria**:
- Lists are visible within a few seconds of opening the view (no "click load" placeholder shown).
- Spinner or loading indicator appears briefly, then lists render.

---

## TC-VN-006: Startup behavior — manual

**Component**: Plugin startup
**Feature**: `startup_behavior = manual`
**Preconditions**: Settings → Startup behavior set to "Manual". Plugin reloaded.

**Steps**:
1. Restart/reload plugin.
2. Open the Apple Reminders view.

**Expected Result**: A placeholder is shown with a button or instruction to load reminders manually.

**Pass Criteria**:
- No AppleScript or network call fires on view open.
- UI shows a "Load reminders" or similar placeholder.
- Clicking the load action triggers data fetch and lists appear.

---

## TC-VN-007: Startup behavior — auto-deferred

**Component**: Plugin startup
**Feature**: `startup_behavior = auto-deferred`
**Preconditions**: Settings → Startup behavior set to "Auto-deferred". Plugin reloaded.

**Steps**:
1. Restart/reload plugin.
2. Open the Apple Reminders view.
3. Wait approximately 2-3 seconds.

**Expected Result**: Data starts loading automatically after a short delay (deferred after workspace ready).

**Pass Criteria**:
- View briefly shows an empty or loading state.
- Without any user action, lists appear within ~3 seconds of view opening.
- No "manual load" button is shown.

---

## TC-VN-008: Narrow mode — sidebar shows, content hidden

**Component**: View layout
**Feature**: Narrow mode (≤480px width) sidebar navigation
**Preconditions**: View is open in a pane that can be resized to below 480px width.

**Steps**:
1. Open the Apple Reminders view.
2. Drag the pane border to narrow the view below 480px.

**Expected Result**: Layout switches to narrow mode: only the sidebar is shown (list selection panel). Content panel hides.

**Pass Criteria**:
- Sidebar (lists + smart cards) is visible.
- Content panel (reminder rows) is not visible.
- No horizontal scrollbar or overflow.

---

## TC-VN-009: Narrow mode — navigate to content and back

**Component**: View layout
**Feature**: Narrow mode list selection → content → back
**Preconditions**: View is in narrow mode (≤480px).

**Steps**:
1. In narrow mode, click any list in the sidebar.
2. Observe the view.
3. Click the back button (←) that appears in the content panel.

**Expected Result**:
- Step 2: Content panel slides in, sidebar hides. Reminder rows for the selected list are shown.
- Step 3: Sidebar slides back in, content panel hides.

**Pass Criteria**:
- Back button (`.ar-back-btn`) is present only in narrow mode content view.
- Navigation between sidebar and content is smooth (no full re-render).
- Selected list state is preserved after going back and re-selecting.

---

## TC-VN-010: Wide mode — sidebar and content visible simultaneously

**Component**: View layout
**Feature**: Wide layout (>480px)
**Preconditions**: View is in a pane wider than 480px.

**Steps**:
1. Open the Apple Reminders view in a wide pane or full window.

**Expected Result**: Both sidebar and content panel are visible side by side.

**Pass Criteria**:
- Sidebar (lists) is on the left.
- Content panel (reminders) is on the right.
- No back button visible.
- Selecting a list updates the content panel in place without navigation.

---

## TC-VN-011: View persists selected list across close/reopen

**Component**: View state persistence
**Feature**: Last-selected list saved to settings
**Preconditions**: View open, lists loaded.

**Steps**:
1. Click any list in the sidebar.
2. Close the Apple Reminders view.
3. Reopen the Apple Reminders view.

**Expected Result**: The previously selected list is automatically re-selected and its reminders are shown.

**Pass Criteria**:
- The same list is highlighted in the sidebar.
- The content panel shows that list's reminders (not an empty/unselected state).
- No additional user click needed to restore selection.
