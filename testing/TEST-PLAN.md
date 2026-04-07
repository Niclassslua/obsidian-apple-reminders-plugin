# Apple Reminders Plugin — Manual Test Plan

## Overview

This document is the entry point for the manual test suite. Each sub-document covers a distinct feature area. Tests are designed to be executed by hand inside Obsidian on macOS.

---

## Test Documents

| # | File | Coverage |
|---|------|----------|
| 1 | [01-view-and-navigation.md](01-view-and-navigation.md) | Opening the view, startup modes, narrow/wide layout, back navigation |
| 2 | [02-sidebar-smart-cards.md](02-sidebar-smart-cards.md) | Smart cards (Today/Scheduled/All/Flagged/Completed), list rows, icons, counts |
| 3 | [03-reminder-display.md](03-reminder-display.md) | Reminder rows, priority badges, due dates, notes, empty states, error states |
| 4 | [04-reminder-completion.md](04-reminder-completion.md) | Checkbox toggle, selection (single / shift / cmd), optimistic vs confirmed state |
| 5 | [05-drag-drop.md](05-drag-drop.md) | Drag formats, insertion line, multi-select drag, modifier-key shortcuts |
| 6 | [06-linked-checkboxes.md](06-linked-checkboxes.md) | Inline checkbox sync, bidirectional state, orphan handling, completion behavior |
| 7 | [07-embedded-cards.md](07-embedded-cards.md) | Embedded card rendering (markdown/apple style), orphan state, YAML fields |
| 8 | [08-sync-modes.md](08-sync-modes.md) | Calm / Balanced / Live sync, auto-refresh interval, idle detection, diff animation |
| 9 | [09-settings.md](09-settings.md) | Every setting and its observable effect on the UI and behavior |
| 10 | [10-cache-and-backend.md](10-cache-and-backend.md) | Cache off/lists/full, cache-first paint, backend auto/native/applescript, performance banner |
| — | [CORRECTIONS.md](CORRECTIONS.md) | Factual errors in 01–10 and their corrections (read before testing) |
| 11 | [11-missing-interactions.md](11-missing-interactions.md) | Smart card non-interactivity, status bar, view focusing, drag action notices, drop in preview/table, orphan prompt buttons, embedded card toggle + refresh + Live Preview + error, list metadata refresh modes, settings buttons, calm mode count sync |

---

## Test Case Format

Each test case follows this structure:

```
## TC-XXX: Title

**Component**: Which UI element or subsystem
**Feature**: The specific behavior under test
**Preconditions**: Required setup before executing steps
**Steps**: Numbered actions to perform by hand
**Expected Result**: What should happen
**Pass Criteria**: Exact, measurable characteristics to verify
**Notes**: Edge cases, known constraints, or related tests
```

---

## Test Environment Requirements

- macOS (Apple Silicon or Intel)
- Obsidian with the Apple Reminders plugin installed and enabled
- At least one Apple Reminders list with 3+ reminders
- At least one list with reminders that have: due dates, priority, and notes
- Obsidian granted permission to Reminders in System Settings → Privacy & Security → Reminders
- A test note open in the editor for drag-drop tests

---

## Test ID Prefix Key

| Prefix | Area |
|--------|------|
| VN | View & Navigation |
| SC | Sidebar & Smart Cards |
| SB | Status Bar |
| RD | Reminder Display |
| RC | Reminder Completion |
| DD | Drag & Drop |
| LC | Linked Checkboxes |
| EC | Embedded Cards |
| SM | Sync Modes |
| ST | Settings |
| CB | Cache & Backend |
