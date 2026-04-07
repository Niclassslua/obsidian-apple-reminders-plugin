# Apple Reminders

![Reminders Plugin used with daily notes](/docs/RemindersPlugin.gif)

A plugin to attempt to bring Apple Reminders into [Obsidian](https://obsidian.md). 

Note: This plugin can get a bit heavy but I've tried to make it as effecient as possible. Any recommendations are welcome.

(I'm not responsible for any loss of data....though this plugin never deletes any reminder, only ever alters their properties)

##### Change Log

v2.0:
- !! Massive overhaul of entire codebase
- Added better refreshing
- Added Settings
- Fixed bugs that blocked reminder access in later MacOS versions

v0.2:
- Implemented basic Filtering
- Displayed more Data
- UI Improvements

# Requirements

This plugin is **macOS desktop only** (`isDesktopOnly: true`). It uses AppleScript or an optional native Swift helper to communicate with Apple Reminders.

> **Privacy**: All Reminders data stays on your Mac. The plugin makes no network requests and sends no telemetry. Caching (when enabled) is stored inside your vault and never leaves it. The optional native helper reads Reminders via macOS EventKit APIs and writes nothing to disk.

# Installation Instructions

### Manual

1. Download and unzip the release folder `obsidian-apple-reminders-plugin.zip`
2. Copy the `obsidian-apple-reminders-plugin` folder into the `.obsidian/plugins` folder
3. Start Obsidian
4. Enable `Apple Reminders` in `Third-Party Plugins`

### Obsidian Built-In Plugin Manager

Add this plugin from the Community Plugins Tab
# How To Use

Create a code block like so:

````
```apple-reminders
list: List Name
```
````

This will fetch all uncompleted reminders in the list `List Name`.

Note:
  - If the list does not exist, it will create it.
  - This uses the [yaml](https://yaml.org) format specification.
  - Nested (aka 'Indented') Reminders don't work. This is cause Apple doesn't expose this feature yet through apple script for some reason. (Bummer, I know.)
  
## Additional Features

#### Pull Specific Reminders

```yaml
list: List Name
reminders:
  - Reminder 1
  - Reminder 2
```

This will do 2 things:
 1. Will Create 'Reminder 1' or 'Reminder 2' if it doesn't exist
 2. If 'Reminder 1' or 'Reminder 2' does exist, it will fetch it and show it's status. 
  - (I.e. it fetches the reminders regardless of whether they are completed, effectively bypassing the default settings of a list only fetching reminders that aren't completed yet.)

#### Filters

```yaml
list: List Name
reminders:
  - Some Random (Possibly) Completed Reminder That Doesn't Matter
filters:
  - date: today - next month
  - priority: high
```

So far only the ```date``` and ```priority``` fields are filterable since those are mostly what I pay attention to. (If you'd like other fields to be implemented please create an issue)

Things to Note:
1. The ```date``` field is parsed using the [Chrono.js](https://github.com/wanasit/chrono) library and thus has all the features (and or issues) that it has. Please refer to it's documentation to see what is available.
  - However please note that the dates are compared using [Moment.js](https://momentjs.com/docs/#/query/is-same/) (specifically the isSame and isBetween (inclusive) functions) and the dates are limited to the 'day' value. This means that times are ignored.
    - So for example, if you try to pull reminders ```between 6am and 5pm``` this will just pull all the reminders on that day rather than limit it to that time period
2. The filters are 'anded' together. I.e. the filters in the example above become `date is between today and next month` **and** `priority is high`.
3. The ```date``` field has a special keyword. If you put:

```yaml
- date: daily note
```
The filter will be replaced by the Title of the Note. This has a caveat that if your Daily Note has an unusual Date Format (that can not be parsed by Chrono.js) this filter will not work and this might result in no reminders being displayed. (If you use this feature and this caveat occurs, please create an issue or comment on an existing one).

# Additional Notes

The blocks sync every few minute. The sync time can be set in the plugin settings.

# Native Helper (optional, faster backend)

By default the plugin uses AppleScript which can be slow (10-25 s) on large collections. You can optionally install a small Swift CLI tool that talks to Reminders directly via EventKit, reducing fetch times to under 2 seconds.

**Reminder order in the sidebar:** The Reminders app can sort lists manually or by due date, priority, and so on. Apple’s EventKit APIs do not expose the exact same ordering as the Reminders window for every sort mode (especially manual drag-and-drop order). The native helper lists incomplete reminders in EventKit’s iteration order, which may differ from what you see in Reminders. After editing reminders outside Obsidian, use **Refresh** or **Full sync** so the plugin reloads data; with **full** cache mode, those actions bypass the cached reminder list for the current list so reordering and other edits are reflected.

**Quick install:**

1. Download the `ar-reminders-helper` binary from the [GitHub Releases](https://github.com/urishiraval/obsidian-apple-reminders-plugin/releases) page.
2. Place it into `.obsidian/plugins/obsidian-apple-reminders-plugin/bin/` inside your vault (or into `~/Library/Application Support/obsidian-apple-reminders-plugin/`).
3. Make it executable: `chmod +x <path>/ar-reminders-helper`
4. In the plugin settings, the status should show "Installed". Set **Backend mode** to "Automatic" or "Native helper".

**Removal:** You can remove the helper from the plugin settings (under **Cleanup**) or simply delete the binary file. The plugin falls back to AppleScript automatically.

For full details (building from source, troubleshooting, security) see [NATIVE_HELPER.md](NATIVE_HELPER.md).

# macOS Permissions & Automation

This plugin uses AppleScript to talk to the Reminders app. macOS may ask you to grant permission for Obsidian to control Reminders.

If you see an error like:

- `No permission to access Reminders. Check macOS Settings → Privacy & Security → Automation and allow Obsidian to control Reminders.`

then:

1. Open **System Settings → Privacy & Security → Automation**.
2. Find **Obsidian** in the list.
3. Make sure **Reminders** is enabled for Obsidian.
4. Restart Obsidian and try again.

If you previously used another Apple Reminders plugin, the same Automation entry is reused. If things still seem stuck, try toggling the Obsidian → Reminders checkbox off and on again, then restart Obsidian.

# Objectives

To add to this list create a Feature Request in Issues and I'll be happy to add it to this list.

(In no particular order)

- [x] Fetch data from Reminders.app for use in Obsidian
  - [x] Figure out how to get data consistantly 
    - using [AppleScript](https://developer.apple.com/library/archive/documentation/AppleScript/Conceptual/AppleScriptLangGuide/introduction/ASLR_intro.html), specifically using [this library](https://www.npmjs.com/package/node-osascript) to execute it for now, until and unless a more efficient way is found
    
- [ ] Display Data in Obsidian in a way that is most usable and uses Obsidian Constructs
  - [x] Figure out how to best display Reminder data
    - Using Svelte (like how the [obsidian-todoist-plugin](https://github.com/jamiebrynes7/obsidian-todoist-plugin) is doing it. Many Thanks!)
  - [ ] Find a way to bring nested or 'indented' reminders into Obsidian (currently not supported in applescript)
  - [ ] Make the Refresh Button work better (currently only refreshes the UI but not the Model, i.e. it doesn't pull from Apple)
  - [ ] Filtering
    - [x] Customize what a List Fetches
    - [x] Filter by Date
    - [ ] ~~Filter by Time~~
      - This doesn't seem nessesary at the moment. However the status may change if enough people want the more fine grained control :)
    - [x] Filter by Priority
    - [ ] Filter by Location
  - [x] Create Status Bar icon and messages to show when the plugin is doing whatever it's doing.
  - [ ] Create an Interface that shows all the Lists in Obsidian at once
  - [ ] ~~Create a 'Today' List (?? Is this redundant now that Filters are implemented?)~~
  
- [ ] Create a mechanism that allows for efficient editing of Reminders via Obsidian
  - [x] Create Reminders through Obsidian
  - [x] Mark Reminders as completed through Obsidian
  - [ ] Due Date and Remind Me Date editing of reminders
  - [ ] List Color editing
  - [ ] Look into bringing the List 'emblems' into Obsidian
  
- [ ] Make this plugin as configurable as possible to allow for multiple use cases
  - [x] Create a settings tab in the Obsidian Menu
  - [x] Make sync time configurable
  - [ ] Make UI more configurable (standardize class names and create a document for it)
  - [x] Make sensible defaults
    
- [ ] Development Things
  - [x] Create Documentation
  - [ ] ~~Create Files for AppleScripts to allow for customization~~

# Feedback

Any bugs or features/recommendations can be made by creating an Issue on this repo


