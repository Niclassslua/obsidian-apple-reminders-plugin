# Test Plan Corrections

This document records factual errors found in the initial test plan after a deeper source code review.

---

## Correction 1: Smart cards are display-only — TC-SC-006 and TC-SC-007 are invalid

**Affected tests:** `02-sidebar-smart-cards.md` → TC-SC-006, TC-SC-007

**What was written:**
> Clicking a smart card filters the content panel to show only those reminders.
> The active smart card has a distinct highlighted state.

**What is true:**
Smart card elements have **no click event handlers** in the source code. They are purely informational count displays. Clicking a smart card does nothing. There is no active/selected state on smart cards.

**Action:** TC-SC-006 and TC-SC-007 are removed. A replacement test (TC-SC-006R) is added in `11-missing-interactions.md` that verifies smart cards are non-interactive.

---

## Correction 2: Calm mode still syncs counts every 120 seconds — TC-SM-001 is partially wrong

**Affected test:** `08-sync-modes.md` → TC-SM-001

**What was written:**
> No timer-based fetch is triggered.
> A manual refresh causes the new reminder to appear.

**What is true:**
Calm mode does NOT auto-refresh reminder content. However, it **does** run a count-only sync every 120 seconds (or the configured `autoRefreshTime`, whichever is greater). Counts in the sidebar may update automatically; only the reminder list content requires manual refresh.

**Correction to Pass Criteria for TC-SM-001:**
- The new reminder is absent from the content panel after 2 minutes. ✓
- The list count badge **may update** automatically without manual action (count sync runs every 120s). This is expected behavior, not a bug.
- Manual refresh (refresh button) is required to show the reminder content.

---

## Correction 3: "Enable cache" performance banner button sets lists-only mode — TC-CB-006

**Affected test:** `10-cache-and-backend.md` → TC-CB-006

**What was written:**
> Cache mode changes to "Full".

**What is true:**
The performance banner button is labeled **"Enable cache (lists only)"** and sets `cacheMode = 'lists'`, not `'full'`. Full cache mode must be enabled manually via Settings.

**Correction to TC-CB-006 Pass Criteria:**
- Cache mode changes to **"Lists"** (not "Full").
- Only list metadata is cached, not reminder content.
- Full cache must be enabled separately in Settings if desired.
