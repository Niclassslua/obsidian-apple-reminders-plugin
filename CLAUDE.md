# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

This is an Obsidian plugin that integrates Apple Reminders into Obsidian using AppleScript. It displays reminders in markdown code blocks and allows users to manage them directly from notes. **macOS only** - requires AppleScript to communicate with the Reminders.app.

## Build and Development Commands

```bash
# Development (watch mode with auto-copy to test vault)
npm run dev

# Build for production
npm run build

# Type check only
tsc -noEmit -skipLibCheck
```

The `dev` command runs two concurrent processes:
- `dev-build`: Watches and builds with esbuild
- `dev-copy`: Watches and copies `main.js` and `manifest.json` to `test-vault/.obsidian/plugins/obsidian-apple-reminders-plugin/`

## Architecture

### Core Components

**Plugin Entry Point** (`src/main.ts`)
- Registers markdown code block processor for `apple-reminders` blocks
- Manages element lifecycle with `elementRegister` (tracks ListElement instances and their subscriptions)
- Auto-refresh using RxJS intervals (configurable via settings)
- Parses YAML spec from code blocks to create reminder lists

**Data Layer** (`src/data/`)
- `apple-integration.ts`: Wraps `node-osascript` with 30-second timeout for AppleScript execution
- `reminders-data.service.ts`: Singleton service exposing methods to get/create lists and reminders, toggle completion status, and apply filters
- `utilities.ts`: Filter predicate logic using `chrono-node` for date parsing and Moment.js for comparison

**UI Components** (`src/ui/`)
- Built with Lit web components (`@customElement` decorators)
- `list.element.ts`: Main container for displaying reminders in a list
- `reminder.element.ts`: Individual reminder display
- `loading-bar.element.ts`: Loading indicator
- `settings.ts`: Plugin settings tab

**Models** (`src/models/shared.models.ts`)
- `AppleReminderSpec`: Code block YAML specification
- `ReminderModel`, `ListModel`, `FilterModel`: Data structures matching AppleScript objects

### Data Flow

1. User creates `apple-reminders` code block with YAML config
2. Plugin parses YAML → creates `ListElement` → fetches data via `RemindersDataService`
3. Service executes AppleScript commands via `executor()` to interact with Reminders.app
4. Returned data is filtered (if filters present) and rendered by Lit components
5. Auto-refresh interval re-fetches data every N seconds (configurable in settings)

### AppleScript Integration

- All macOS Reminders.app interactions go through AppleScript strings in `reminders-data.service.ts`
- Scripts handle both reading (get properties) and writing (create, toggle completion)
- Error handling in AppleScript: try/catch blocks auto-create missing lists/reminders
- 30-second timeout enforced in `apple-integration.ts:10-14` to prevent hanging

### Filter System

Filters are applied in `reminders-data.service.ts:48-50` using `predicate()` from `utilities.ts`:
- **Date filters**: Parsed by Chrono.js, compared at day granularity (ignores time)
- Special keyword `"daily note"` replaces filter with current file name
- **Priority filters**: Maps `high/medium/low` to Apple's numeric values (1/5/9)
- Filters are ANDed together (all must match)

### TypeScript Configuration

- Uses experimental decorators for Lit components (`experimentalDecorators: true`)
- Strict null checks enabled
- Source maps inlined for debugging
- Base URL set to "." for absolute imports from `src/`

## Important Notes

- Nested/indented reminders are not supported (AppleScript limitation)
- The refresh button in UI only re-renders, doesn't re-fetch from Apple (known issue per README)
- Date filters compare at day level only - time ranges are ignored
- Plugin never deletes reminders, only modifies their properties
- Elements are registered in `elementRegister` and subscriptions must be cleaned up in `onunload()`
