# Native AR Reminders Helper

## Overview

This plugin can talk to Apple Reminders in two ways:

- **AppleScript backend** (default / legacy): Uses `osascript` via `node-osascript`. Simple but can be slow (10-25 s) on large collections.
- **Native helper backend**: A small Swift CLI that uses EventKit to query Reminders directly and returns JSON. Significantly faster and more reliable for big datasets.

The native helper is **completely optional**. The plugin works without it by falling back to AppleScript. No data ever leaves your Mac.

## How the plugin finds the helper

The plugin searches for the helper binary in this order:

1. **Plugin folder** (per-vault):
   `<vault>/.obsidian/plugins/obsidian-apple-reminders-plugin/bin/ar-reminders-helper`

2. **Global Application Support** (shared across vaults):
   `~/Library/Application Support/obsidian-apple-reminders-plugin/ar-reminders-helper`

The first executable binary found is used. If neither location has the helper, the plugin falls back to AppleScript and shows "Not installed" in the settings.

## Installation

### Option A: Download a prebuilt binary (recommended for most users)

1. Go to the plugin's **GitHub Releases** page.
2. Download the `ar-reminders-helper` binary for your architecture (Apple Silicon or Intel).
3. Place it into one of the two supported locations:
   - **Per-vault**: `<vault>/.obsidian/plugins/obsidian-apple-reminders-plugin/bin/ar-reminders-helper`
   - **Global**: `~/Library/Application Support/obsidian-apple-reminders-plugin/ar-reminders-helper`
4. Make sure it is executable:
   ```bash
   chmod +x <path-to-binary>/ar-reminders-helper
   ```
   (The plugin also attempts to fix permissions automatically if the file exists but isn't executable.)
5. In Obsidian, open the plugin settings and click **Re-scan** or reload the plugin. The status should change to "Installed".

### Option B: Build from source (developers and power users)

The Swift source lives in `native/ar-reminders-helper` as a SwiftPM package. Requirements: Xcode or the Swift toolchain.

```bash
cd "<vault>/.obsidian/plugins/obsidian-apple-reminders-plugin"
bash build-native-helper.sh
```

This builds a release binary and copies it to `bin/ar-reminders-helper` inside the plugin folder.

## How the plugin chooses the backend

The setting **Integration backend** (in the plugin settings tab) controls this:

| Mode | Behaviour |
|------|-----------|
| **Automatic** (default) | Use native helper when found, otherwise AppleScript. |
| **Native helper** | Always use the helper. Shows an error if it is missing. |
| **AppleScript** | Always use AppleScript, even if the helper is available. |

Internally, the plugin routes all data access through a `RemindersBackend` abstraction. Both `AppleScriptBackend` and `NativeCliBackend` populate the same cache structure, so caching and UI behaviour are identical regardless of backend.

## Supported commands

The helper supports these commands (all output JSON to stdout):

| Command | Returns |
|---------|---------|
| `lists` | `ListModel[]` (id, name, color, emblem?, reminderCount?) |
| `list-counts` | `{ [listName: string]: number }` |
| `smart-counts` | `SmartListCounts` (today, scheduled, all, flagged, completed) |
| `reminders --list <name\|id>` | `ReminderModel[]` (incomplete reminders) |
| `toggle --list <name\|id> --reminder <name\|id>` | `ReminderModel` (toggled reminder) |

All JSON shapes are compatible with `src/models/shared.models.ts`.

## Removal / cleanup

### From the plugin settings

1. Open the plugin settings in Obsidian.
2. Under **Integration backend**, if the helper is installed you will see a **Cleanup** section.
3. Click **Remove** and confirm. The helper binary is deleted and the plugin switches to AppleScript.

### Manual removal

Delete the helper binary from wherever you installed it:

```bash
# Per-vault
rm "<vault>/.obsidian/plugins/obsidian-apple-reminders-plugin/bin/ar-reminders-helper"

# Global
rm ~/Library/Application\ Support/obsidian-apple-reminders-plugin/ar-reminders-helper
```

If you are uninstalling the entire plugin, simply remove the whole `obsidian-apple-reminders-plugin` folder from your vault's `.obsidian/plugins/` directory. If you also installed the global helper, delete that too.

## Troubleshooting

| Problem | What to check |
|---------|---------------|
| Settings show "Not installed" | Verify the binary exists at one of the two supported paths, and that it is executable (`chmod +x`). Click **Re-scan** after placing it. |
| "Native backend selected but helper is unavailable" in console | Same as above. Also check the debug log for the exact paths searched. |
| Helper errors about Reminders permission | Go to **System Settings > Privacy & Security > Reminders** and ensure Obsidian is allowed. Restart Obsidian. |
| Build fails with `swift build` errors | Make sure Xcode or the Swift toolchain is installed. Check `NATIVE_HELPER.md` for build instructions. |
| Performance is not faster than AppleScript | Enable **Debug mode** and **Performance measurements** in the plugin settings and compare the timing logs. Confirm the console shows `NativeBackend` logs, not `AppleScript` logs. |

## Security and privacy

- **Local only**: The helper reads Reminders via macOS EventKit APIs and prints JSON to stdout. It makes no network connections and writes no files.
- **No auto-updater**: The plugin never downloads or updates the helper automatically. You opt in to installing (or updating) it manually.
- **Permissions**: The helper inherits Obsidian's macOS Reminders permission. If Obsidian is not authorised to access Reminders, the helper will fail the same way AppleScript does.
- **Vault storage**: All caching happens inside the vault via the plugin's file cache store. The helper itself stores nothing.
- **Obsidian policy compliance**: This plugin uses Node.js APIs and is marked `isDesktopOnly: true`. It accesses macOS Reminders via system APIs (not arbitrary files). There is no telemetry, no ads, and no obfuscated code.

## Test matrix

Use this matrix when verifying native helper behaviour across configurations. Enable **Debug mode** and **Performance measurements** in the plugin settings to see detailed logs for each scenario.

| # | Scenario | Backend mode | Helper state | Expected behaviour |
|---|----------|-------------|--------------|-------------------|
| 1 | Fresh install, no helper | Auto | Not present | AppleScript backend used. Settings show "Not installed" with install guidance. Console logs `Using AppleScriptBackend (native helper not found)`. |
| 2 | Fresh install, no helper | Native | Not present | Error logged: "Native backend selected but helper is unavailable". Falls back to AppleScript. Settings show "Not installed" with warning. |
| 3 | Helper in plugin folder | Auto | `bin/ar-reminders-helper` executable | NativeCliBackend used. Settings show "Installed (plugin folder)". Console logs `Using NativeCliBackend`. |
| 4 | Helper in global folder only | Auto | `~/Library/Application Support/...` executable | NativeCliBackend used. Settings show "Installed (Application Support)". |
| 5 | Helper in both locations | Auto | Both present | Plugin-local helper takes priority. Settings show "Installed (plugin folder)". |
| 6 | Helper present, mode = AppleScript | AppleScript | Present and executable | AppleScript backend used despite helper being available. Console logs `Using AppleScriptBackend (mode=applescript)`. |
| 7 | Helper exists but not executable | Auto | Present, `chmod 644` | Plugin attempts `chmod 755`. If successful, NativeCliBackend is used. If chmod fails, falls back to AppleScript with "not executable" warning. |
| 8 | Permission denied (Reminders) | Any | Executable | Helper or AppleScript fails with a permission error. Console shows `RemindersPermissionError`. Settings guidance tells user to check System Settings. |
| 9 | Remove via settings button | Any | Installed (plugin) | After confirmation, binary is deleted. Backend switches to AppleScript. Settings status changes to "Not installed". |
| 10 | Remove via settings button | Any | Installed (global) | After confirmation, global binary is deleted. Backend switches to AppleScript. |
| 11 | Non-macOS platform | Any | N/A | Settings show platform note. Helper discovery returns "only available on macOS". AppleScript backend used (which also won't work on non-macOS). |
| 12 | Performance comparison | Switch between modes | Executable | Compare `PerfTracer` timings for `getListsWithCountsAndSmart`. Native should be under 2 s vs 10-25 s for AppleScript on large collections. |
| 13 | Switch mode in settings | Native -> AppleScript | Executable | `ensureBackend()` re-runs immediately. Console logs backend change. Next data load uses the new backend. |
| 14 | Reload plugin after install | Auto | Just placed binary | After reload, `ensureBackend()` finds the helper. Console confirms NativeCliBackend. |
