# 08 — Sync Modes & Auto-Refresh

---

## TC-SM-001: Calm mode — no automatic refresh

**Component**: Auto-refresh, sync mode
**Feature**: `sync_mode = calm` — no background polling
**Preconditions**: Settings → Sync mode = "Calm". View open with a list selected.

**Steps**:
1. Set sync mode to "Calm".
2. Open the view and select a list.
3. In Apple Reminders, add a new reminder to the selected list.
4. Wait 2 minutes without interacting with the plugin.
5. Observe the content panel.

**Expected Result**: The new reminder does NOT appear automatically. No background refresh occurs.

**Pass Criteria**:
- After 2 minutes, the new reminder is still absent.
- A manual refresh (refresh button) causes the new reminder to appear.
- No timer-based fetch is triggered.

---

## TC-SM-002: Balanced mode — auto-refresh when idle

**Component**: Auto-refresh, sync mode
**Feature**: `sync_mode = balanced` — refreshes when user is idle (≥4 seconds)
**Preconditions**: Settings → Sync mode = "Balanced". Auto-refresh interval set to 60 seconds (minimum for test).

**Steps**:
1. Open the view. Select a list.
2. In Apple Reminders, add a new reminder to the selected list.
3. Return to Obsidian and remain idle (no clicks, no typing) for the refresh interval + 4 seconds.
4. Observe the content panel.

**Expected Result**: The new reminder appears automatically after the idle + interval period.

**Pass Criteria**:
- Reminder appears without any user-initiated refresh action.
- Update occurs only when user is idle (not while actively typing or clicking).
- If user interacts within the interval, the update is delayed until next idle period.

---

## TC-SM-003: Balanced mode — pending update queued during activity

**Component**: Auto-refresh, idle detection
**Feature**: Changes queued during user activity, applied on next idle
**Preconditions**: Sync mode = "Balanced". A list is selected.

**Steps**:
1. Add a new reminder in Apple Reminders to the selected list.
2. In Obsidian, continuously click or type at regular intervals (preventing idle state).
3. After ~30 seconds, stop all interaction.
4. Wait 4+ seconds.

**Expected Result**: The new reminder appears only after the 4-second idle threshold is crossed.

**Pass Criteria**:
- Reminder does not appear while user is actively interacting.
- Reminder appears ~4 seconds after last interaction stops.

---

## TC-SM-004: Live mode — continuous auto-refresh

**Component**: Auto-refresh, sync mode
**Feature**: `sync_mode = live` — refreshes on interval regardless of idle state
**Preconditions**: Settings → Sync mode = "Live". Refresh interval = 60s.

**Steps**:
1. Open the view. Select a list.
2. Add a new reminder in Apple Reminders.
3. Actively interact with Obsidian (type, click) for 30 seconds.
4. Wait for the full refresh interval to pass.

**Expected Result**: The new reminder appears after the refresh interval, even if the user was active.

**Pass Criteria**:
- Reminder appears at approximately the configured interval.
- Appearance is not delayed by user activity.
- Diff animation is applied smoothly (fade in for new reminder).

---

## TC-SM-005: Diff animation — new reminder fades in

**Component**: View diff algorithm
**Feature**: New reminders appear with a fade-in animation during auto-refresh
**Preconditions**: Sync mode = "Live". View open with a list selected.

**Steps**:
1. Add a new reminder in Apple Reminders to the currently selected list.
2. Wait for the auto-refresh to fire.
3. Observe the content panel as the new reminder appears.

**Expected Result**: The new reminder row fades in (opacity transition) rather than appearing instantly.

**Pass Criteria**:
- New row is briefly transparent then fades to full opacity.
- Existing rows remain in place (no full re-render / flicker).
- Scroll position is preserved during the update.

---

## TC-SM-006: Diff animation — deleted reminder fades out

**Component**: View diff algorithm
**Feature**: Removed reminders fade out during auto-refresh
**Preconditions**: Sync mode = "Live". View open with a list selected.

**Steps**:
1. In Apple Reminders, delete or complete a reminder from the selected list.
2. Wait for the auto-refresh to fire.
3. Observe the content panel.

**Expected Result**: The deleted/completed reminder fades out and its row is removed.

**Pass Criteria**:
- Row fades out (opacity transition) before being removed from the DOM.
- Other rows do not jump or reflow abruptly.

---

## TC-SM-007: Diff algorithm — reordered reminder moves in DOM

**Component**: View diff algorithm
**Feature**: Reordered reminders are moved in the DOM, not re-rendered
**Preconditions**: Sync mode = "Live". A list selected with ≥4 reminders.

**Steps**:
1. In Apple Reminders, change the order of reminders (drag a reminder to a different position in a list).
2. Wait for the auto-refresh to trigger.
3. Observe the plugin content panel.

**Expected Result**: The reminder moves to reflect its new order position.

**Pass Criteria**:
- Reordered reminder appears in the new position.
- Existing reminder rows are not fully re-rendered (no flicker/flash for unchanged rows).
- Scroll position is preserved.

---

## TC-SM-008: Auto-refresh interval setting

**Component**: Auto-refresh interval
**Feature**: Interval setting controls how often refreshes occur
**Preconditions**: Sync mode = "Live" or "Balanced".

**Steps**:
1. Set the auto-refresh interval to the minimum (60 seconds).
2. Open the view. Select a list.
3. Add a reminder in Apple Reminders.
4. Time how long until the reminder appears in the plugin.

**Expected Result**: The reminder appears in approximately 60 seconds.

**Pass Criteria**:
- Reminder appears within ~60-70 seconds.
- No refresh occurs before the interval has elapsed (no premature fetches).

---

## TC-SM-009: "Load Apple Reminders now" command in manual mode

**Component**: Command palette, manual startup
**Feature**: Manual load command triggers initial data fetch
**Preconditions**: Startup behavior = "Manual". View open in placeholder state.

**Steps**:
1. Open the view (it shows a placeholder, no data loaded).
2. Open command palette.
3. Run "Load Apple Reminders now".

**Expected Result**: Lists and reminders load immediately.

**Pass Criteria**:
- Lists appear in the sidebar.
- Selecting a list loads reminders.
- Command is effective even if run from outside the view (e.g., command palette while another file is focused).
