import { PluginSettingTab, App, Setting, Notice } from "obsidian";
import AppleRemindersPlugin from "../main";
import { Logger } from "../data/logger";
import { PerfTracer } from "../data/perf-tracer";
import { RemindersDataService } from "../data/reminders-data.service";
import type { HelperStatus } from "../data/reminders-data.service";
import { FolderSuggestModal } from "./folder-suggest-modal";
import type { IconWeight } from "../models/shared.models";
import type {
	BackendMode,
	CacheMode,
	CompletedReminderBehavior,
	DropFormat,
	EmbeddedCardStyle,
	LinkedNoteDisplayMode,
	ListIconsLoadMode,
	ListRefreshMode,
	OpenMode,
	PluginIconStyle,
	PriorityColorMode,
	ReminderSyncDirection,
	StartupLoadMode,
	SyncMode,
} from "../models/settings.types";

// Re-export for consumers that still import from settings.ts
export type {
	BackendMode,
	CacheMode,
	CompletedReminderBehavior,
	DropFormat,
	EmbeddedCardStyle,
	LinkedNoteDisplayMode,
	ListIconsLoadMode,
	ListRefreshMode,
	OpenMode,
	PluginIconStyle,
	PriorityColorMode,
	ReminderSyncDirection,
	StartupLoadMode,
	SyncMode,
} from "../models/settings.types";
export type { AppleRemindersPluginSettings } from "../models/settings.types";
export { DEFAULT_SETTINGS } from "../models/settings.types";

function helperStatusText(status: HelperStatus): string {
	if (!status.found && !status.path) {
		return 'Not installed';
	}
	if (status.found && !status.executable) {
		const loc = status.location === 'plugin' ? 'plugin folder' : 'Application Support';
		return `Found in ${loc} but not executable`;
	}
	if (status.executable && status.location) {
		const loc = status.location === 'plugin' ? 'plugin folder' : 'Application Support';
		return `Installed (${loc})`;
	}
	return 'Not installed';
}

function helperStatusIcon(status: HelperStatus): string {
	if (status.executable) return '\u2705'; // green checkmark
	if (status.found) return '\u26A0\uFE0F'; // warning
	return '\u274C'; // red X
}

export class RemindersSettingTab extends PluginSettingTab {
	plugin: AppleRemindersPlugin;

	constructor(app: App, plugin: AppleRemindersPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	private addSectionIntro(containerEl: HTMLElement, text: string): void {
		const el = containerEl.createDiv({ cls: 'setting-item-description' });
		el.style.marginBottom = '10px';
		el.setText(text);
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl).setName('Apple Reminders Plugin').setHeading();

		const introEl = containerEl.createDiv({ cls: 'setting-item-description' });
		introEl.style.marginBottom = '16px';
		introEl.setText(
			'Shows your Apple Reminders in Obsidian, lets you drag reminders into notes, and can keep completion in sync between linked notes and the Reminders app. ' +
			'Settings here only affect this plugin.',
		);

		new Setting(containerEl).setName('General').setHeading();
		this.addSectionIntro(
			containerEl,
			'When the view refreshes, how it opens from the ribbon or command, and how lists load at startup.',
		);

		new Setting(containerEl)
			.setName('Sync mode')
			.setDesc(
				'Controls how often the Reminders view updates from Apple Reminders while you have a list open. ' +
				'Calm waits for you to refresh; Balanced and Live poll on a schedule (see below).',
			)
			.addDropdown(dropdown => dropdown
				.addOption('calm', 'Calm — Only sync when you press refresh')
				.addOption('balanced', 'Balanced — Sync automatically, update when idle')
				.addOption('live', 'Live — Sync and update continuously with smooth transitions')
				.setValue(this.plugin.settings.syncMode)
				.onChange(async (value) => {
					this.plugin.settings.syncMode = value as SyncMode;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl)
			.setName('Auto refresh interval (seconds)')
			.setDesc('How often the plugin checks Apple Reminders for changes in Balanced and Live modes.')
			.setTooltip('300 seconds = 5 minutes')
			.addSlider(slider => slider
				.setLimits(60, 600, 10)
				.setValue(this.plugin.settings.autoRefreshTime)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.autoRefreshTime = value;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl)
			.setName('Default open mode')
			.setDesc('Where the Apple Reminders view opens when you use the ribbon icon or the “Open Apple Reminders” command.')
			.addDropdown(dropdown => dropdown
				.addOption('sidebar', 'Right Sidebar')
				.addOption('tab', 'New Tab')
				.addOption('window', 'New Window (popout)')
				.setValue(this.plugin.settings.defaultOpenMode)
				.onChange(async (value) => {
					this.plugin.settings.defaultOpenMode = value as OpenMode;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Plugin icon')
			.setDesc('Ribbon button and workspace tab: Obsidian’s default list icon, or the bundled Apple Reminders image so the pane is easier to spot.')
			.addDropdown(dropdown => dropdown
				.addOption('default', 'Default (Obsidian style)')
				.addOption('apple', 'Apple Reminders image')
				.setValue(this.plugin.settings.pluginIconStyle ?? 'default')
				.onChange(async (value) => {
					this.plugin.settings.pluginIconStyle = value as PluginIconStyle;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl)
			.setName('Startup behavior')
			.setDesc(
				'When the Apple Reminders view is restored after launch: Auto waits for the workspace (recommended). Manual loads when you click. Immediate loads right away (legacy; can slow startup).',
			)
			.addDropdown(dropdown => dropdown
				.addOption('auto-deferred', 'Auto (recommended) — Load after workspace ready')
				.addOption('manual', 'Manual — Load only when I click')
				.addOption('immediate', 'Immediate — Load right away (legacy)')
				.setValue(this.plugin.settings.startupLoadMode ?? 'auto-deferred')
				.onChange(async (value) => {
					this.plugin.settings.startupLoadMode = value as StartupLoadMode;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl).setName('Appearance').setHeading();
		this.addSectionIntro(
			containerEl,
			'How priority badges and list symbol weight look in the Reminders pane (not inside note content).',
		);

		new Setting(containerEl)
			.setName('Default priority color mode')
			.setDesc('How priority badges are colored when a list does not override colors.')
			.addDropdown(dropdown => dropdown
				.addOption('preset', 'Preset colors (blue/orange/red)')
				.addOption('accent', 'Use list accent color')
				.setValue(this.plugin.settings.defaultPriorityColorMode)
				.onChange(async (value) => {
					this.plugin.settings.defaultPriorityColorMode = value as PriorityColorMode;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('List icon style')
			.setDesc('Weight of SF Symbols used for list icons in the Reminders pane.')
			.addDropdown(dropdown => dropdown
				.addOption('regular', 'Regular')
				.addOption('bold', 'Bold')
				.setValue(this.plugin.settings.iconWeight)
				.onChange(async (value) => {
					this.plugin.settings.iconWeight = value as IconWeight;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl).setName('Sidebar').setHeading();
		this.addSectionIntro(
			containerEl,
			'Counts and custom icons next to list names in the Reminders sidebar.',
		);

		new Setting(containerEl)
			.setName('Show list counts')
			.setDesc('Show the number of incomplete reminders to the right of each list in the sidebar.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.showListCounts)
				.onChange(async (value) => {
					this.plugin.settings.showListCounts = value;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl)
			.setName('Show zero counts')
			.setDesc('When enabled, lists with zero incomplete reminders still show a “0” badge. When disabled, the count is hidden.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.showZeroListCounts)
				.onChange(async (value) => {
					this.plugin.settings.showZeroListCounts = value;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
				}));

		new Setting(containerEl)
			.setName('Show list icons')
			.setDesc('Show custom list icons (emblems) in the sidebar. Turn off for faster loading.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.showListIcons ?? true)
				.onChange(async (value) => {
					this.plugin.settings.showListIcons = value;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
					this.display();
				}));

		if (this.plugin.settings.showListIcons !== false) {
			new Setting(containerEl)
				.setName('List icon load')
				.setDesc(
					'Eager waits for icons before showing lists. Lazy shows lists first with a default icon, then loads custom icons in the background.',
				)
				.addDropdown(dropdown => dropdown
					.addOption('eager', 'Eager — wait for icons')
					.addOption('lazy', 'Lazy — show lists first, icons later')
					.setValue(this.plugin.settings.listIconsLoadMode ?? 'eager')
					.onChange(async (value) => {
						this.plugin.settings.listIconsLoadMode = value as ListIconsLoadMode;
						await this.plugin.saveSettings();
						this.plugin.notifySettingsChanged();
					}));
		}

		new Setting(containerEl).setName('Drag and drop').setHeading();
		this.addSectionIntro(
			containerEl,
			'What gets inserted into a note when you drag a reminder from the sidebar.',
		);

		new Setting(containerEl)
			.setName('Default drop format')
			.setDesc('How reminders are inserted when you drop them from the sidebar (unless you chose “Always ask”).')
			.addDropdown(dropdown => dropdown
				.addOption('inline_checkbox', 'Inline Checkbox')
				.addOption('embedded_card', 'Embedded Card')
				.addOption('plain_text', 'Plain Text')
				.addOption('always_ask', 'Always Ask')
				.setValue(this.plugin.settings.defaultDropFormat ?? 'inline_checkbox')
				.onChange(async (value) => {
					this.plugin.settings.defaultDropFormat = value as DropFormat;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Embedded card style')
			.setDesc('How embedded reminder cards look when rendered in Markdown notes.')
			.addDropdown(dropdown => dropdown
				.addOption('markdown', 'Obsidian (Markdown)')
				.addOption('apple', 'Apple')
				.setValue(this.plugin.settings.embeddedCardStyle === 'apple' ? 'apple' : 'markdown')
				.onChange(async (value) => {
					this.plugin.settings.embeddedCardStyle = value as EmbeddedCardStyle;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl).setName('Linked notes').setHeading();
		this.addSectionIntro(
			containerEl,
			'Where new linked notes are saved and how the reminder block at the top of those notes looks.',
		);

		new Setting(containerEl)
			.setName('Default note folder')
			.setDesc('Fallback folder for linked notes when no per-list folder is set and you did not pick a folder while dragging.')
			.addText(text => {
				text
					.setPlaceholder('e.g. Reminders')
					.setValue(this.plugin.settings.linkedNoteDefaultFolder ?? '')
					.onChange(async (value) => {
						this.plugin.settings.linkedNoteDefaultFolder = value;
						await this.plugin.saveSettings();
					});
			})
			.addButton(button => button
				.setButtonText('Browse')
				.onClick(() => {
					const modal = new FolderSuggestModal(this.app, async (folder) => {
						this.plugin.settings.linkedNoteDefaultFolder = folder.path;
						await this.plugin.saveSettings();
						this.display();
					});
					modal.open();
				}));

		new Setting(containerEl)
			.setName('Header block display')
			.setDesc(
				'How the reminder block at the top of a linked note is rendered. ' +
				'Banner gives a prominent header; Card matches inline reminder cards.',
			)
			.addDropdown(dropdown => {
				dropdown
					.addOption('banner', 'Banner')
					.addOption('card', 'Card')
					.setValue(this.plugin.settings.linkedNoteDisplayMode ?? 'banner')
					.onChange(async (value) => {
						this.plugin.settings.linkedNoteDisplayMode = value as LinkedNoteDisplayMode;
						await this.plugin.saveSettings();
						this.plugin.notifySettingsChanged();
					});
			});

		this.renderLinkedNoteFolderMappings(containerEl);

		new Setting(containerEl).setName('Note sync').setHeading();
		this.addSectionIntro(
			containerEl,
			'How completion changes move between linked notes and Apple Reminders, and what happens to note content when you complete a reminder.',
		);

		new Setting(containerEl)
			.setName('Sync direction')
			.setDesc(
				'Controls whether ticking a linked item in Obsidian updates Reminders, changes in Reminders update the note, or both. ' +
				'One-way options help if you only want edits from one side.',
			)
			.addDropdown(dropdown => dropdown
				.addOption('bidirectional', 'Bidirectional')
				.addOption('obsidian_to_reminders', 'Obsidian → Reminders only')
				.addOption('reminders_to_obsidian', 'Reminders → Obsidian only')
				.setValue(this.plugin.settings.reminderSyncDirection ?? 'bidirectional')
				.onChange(async (value) => {
					this.plugin.settings.reminderSyncDirection = value as ReminderSyncDirection;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('When reminder is completed')
			.setDesc('Whether linked checklist lines or embedded cards stay in the note or are removed after you complete the reminder.')
			.addDropdown(dropdown => dropdown
				.addOption('keep', 'Keep (Default)')
				.addOption('remove', 'Remove')
				.setValue(this.plugin.settings.completedReminderBehavior ?? 'keep')
				.onChange(async (value) => {
					this.plugin.settings.completedReminderBehavior = value as CompletedReminderBehavior;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl).setName('Connection to Apple Reminders (macOS)').setHeading();
		this.addSectionIntro(
			containerEl,
			'How this plugin reads Reminders on your Mac: faster native helper, or AppleScript with no extra install.',
		);

		if (process.platform !== 'darwin') {
			const noteEl = containerEl.createDiv({ cls: 'setting-item-description' });
			noteEl.style.marginBottom = '12px';
			noteEl.setText('The native Reminders helper is only available on macOS. On this platform, the plugin uses AppleScript or is unavailable.');
		}

		new Setting(containerEl)
			.setName('Backend mode')
			.setDesc(
				'Picks how the plugin talks to Apple Reminders. The native helper is much faster but needs a one-time install of a small companion tool; AppleScript works without it.',
			)
			.addDropdown(dropdown => dropdown
				.addOption('auto', 'Automatic — native when available, otherwise AppleScript')
				.addOption('native', 'Native helper — fast, requires companion install')
				.addOption('applescript', 'AppleScript — compatible, no extra install')
				.setValue(this.plugin.settings.backendMode ?? 'auto')
				.onChange(async (value) => {
					this.plugin.settings.backendMode = value as BackendMode;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
					this.display();
				}));

		this.renderHelperStatus(containerEl);

		new Setting(containerEl).setName('Performance and cache').setHeading();
		this.addSectionIntro(
			containerEl,
			'Optional vault cache for speed, how often list metadata refreshes, and a button to pull everything from Reminders again.',
		);

		new Setting(containerEl)
			.setName('Reminders cache')
			.setDesc(
				'Stores reminder data on disk in this vault so large collections load faster. ' +
				'Nothing is sent off your machine; vault files may still be readable by other apps on this device.',
			)
			.addDropdown(dropdown => {
				const current = this.plugin.settings.cacheMode ?? 'off';
				dropdown
					.addOption('off', 'Off — No extra cache (maximum privacy)')
					.addOption('lists', 'Lists only — Cache list names, colors, and order')
					.addOption('full', 'Lists + reminders — Cache full reminder contents')
					.setValue(current)
					.onChange(async (value) => {
						const previous = this.plugin.settings.cacheMode ?? 'off';

						if (value === 'full' && previous !== 'full') {
							const confirmed = window.confirm(
								[
									'Enabling "Lists + reminders" cache will store reminder titles, notes, dates, and flags',
									'unencrypted in this vault. Anyone who can read your vault files (local users, malware,',
									'or synced services) could also read this cached reminder data.',
									'',
									'Do you understand and still want to enable the full cache?',
								].join(' '),
							);

							if (!confirmed) {
								dropdown.setValue(previous);
								return;
							}
						}

						this.plugin.settings.cacheMode = value as CacheMode;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('When to re-fetch list metadata')
			.setDesc(
				'List names, colors, and order. Only on Full sync: when you run Full sync. On every Refresh: also when you refresh or auto-refresh. Every N minutes: on a timer.',
			)
			.addDropdown(dropdown => dropdown
				.addOption('full_sync_only', 'Only on Full sync')
				.addOption('on_refresh', 'On every Refresh')
				.addOption('interval', 'Every N minutes')
				.setValue(this.plugin.settings.listRefreshMode ?? 'full_sync_only')
				.onChange(async (value) => {
					this.plugin.settings.listRefreshMode = value as ListRefreshMode;
					await this.plugin.saveSettings();
					this.plugin.notifySettingsChanged();
					this.display();
				}));

		if ((this.plugin.settings.listRefreshMode ?? 'full_sync_only') === 'interval') {
			new Setting(containerEl)
				.setName('List metadata refresh interval (minutes)')
				.setDesc('How often to re-fetch list names, colors, and order from Apple Reminders.')
				.addSlider(slider => slider
					.setLimits(5, 60, 5)
					.setValue(this.plugin.settings.listRefreshIntervalMinutes ?? 10)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.listRefreshIntervalMinutes = value;
						await this.plugin.saveSettings();
						this.plugin.notifySettingsChanged();
					}));
		}

		new Setting(containerEl)
			.setName('Run full sync now')
			.setDesc(
				'Pulls list names, colors, order, counts, and reminders from Apple Reminders and updates the cache. Use after you change something in Reminders and want the plugin to match immediately.',
			)
			.addButton(button => button
				.setButtonText('Full sync')
				.onClick(() => {
					void this.plugin.triggerFullSync();
					new Notice('Full sync started.');
				}));

		new Setting(containerEl).setName('Developer').setHeading();
		this.addSectionIntro(
			containerEl,
			'Only if you are troubleshooting or reporting an issue. Console logging adds noise for normal use.',
		);

		new Setting(containerEl)
			.setName('Debug mode')
			.setDesc('Verbose logs in the developer console (Cmd+Option+I). Use when diagnosing Apple integration problems.')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.debugMode)
				.onChange(async (value) => {
					this.plugin.settings.debugMode = value;
					Logger.setDebugMode(value);
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Performance measurements')
			.setDesc('Logs detailed timing for Reminders operations in the developer console (tables and durations).')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.performanceProfilingEnabled)
				.onChange(async (value) => {
					this.plugin.settings.performanceProfilingEnabled = value;
					PerfTracer.setEnabled(value);
					await this.plugin.saveSettings();
				}));

		this.renderCleanupSection(containerEl);
	}

	private renderLinkedNoteFolderMappings(containerEl: HTMLElement): void {
		const mappingDesc = containerEl.createDiv({ cls: 'setting-item-description' });
		mappingDesc.style.marginBottom = '8px';
		mappingDesc.setText(
			'Set a target folder for each Reminders list. When you create a linked note for a reminder, ' +
			'the note is placed in the folder configured for its list. If no per-list folder is set, ' +
			'the default note folder above is used. Drag-and-drop always overrides these settings.'
		);

		void (async () => {
			try {
				const { lists } = await RemindersDataService.getListsWithCountsAndSmart();
				if (lists.length === 0) {
					const emptyEl = containerEl.createDiv({ cls: 'setting-item-description' });
					emptyEl.setText('No Reminders lists found. Open the Apple Reminders sidebar first to load your lists.');
					return;
				}

				for (const list of lists) {
					const current = this.plugin.settings.linkedNoteFolderByList[list.name] ?? '';
					new Setting(containerEl)
						.setName(list.name)
						.setDesc(`Target folder for notes linked to reminders in "${list.name}".`)
						.addText(text => {
							text
								.setPlaceholder('Use default folder')
								.setValue(current)
								.onChange(async (value) => {
									if (value) {
										this.plugin.settings.linkedNoteFolderByList[list.name] = value;
									} else {
										delete this.plugin.settings.linkedNoteFolderByList[list.name];
									}
									await this.plugin.saveSettings();
								});
						})
						.addButton(button => button
							.setButtonText('Browse')
							.onClick(() => {
								const modal = new FolderSuggestModal(this.app, async (folder) => {
									this.plugin.settings.linkedNoteFolderByList[list.name] = folder.path;
									await this.plugin.saveSettings();
									this.display();
								});
								modal.open();
							}));
				}
			} catch {
				const errorEl = containerEl.createDiv({ cls: 'setting-item-description' });
				errorEl.setText('Could not load Reminders lists. Open the Apple Reminders sidebar first, then re-open settings.');
			}
		})();
	}

	private renderHelperStatus(containerEl: HTMLElement): void {
		const status: HelperStatus = RemindersDataService.getHelperStatus();
		const icon = helperStatusIcon(status);
		const text = helperStatusText(status);

		const statusSetting = new Setting(containerEl)
			.setName(`Native helper status: ${icon} ${text}`)
			.setDesc(
				'The native helper is a small Swift tool that reads your Reminders via macOS APIs and returns JSON to this plugin. ' +
				'All data stays on your Mac; nothing is sent over the network.'
			);

		statusSetting.addButton(button => button
			.setButtonText('Re-scan')
			.setTooltip('Check again whether the native helper is installed.')
			.onClick(() => {
				this.display();
				new Notice('Helper status refreshed.');
			}),
		);

		if (!status.executable) {
			const guideSetting = new Setting(containerEl)
				.setName('How to install the native helper')
				.setDesc(
					'Download the prebuilt helper from the plugin\'s GitHub Releases page and place it into this plugin\'s bin/ folder, ' +
					'or build from source with "bash build-native-helper.sh" in the plugin directory. ' +
					'See NATIVE_HELPER.md for full instructions.'
				);

			guideSetting.descEl.createEl('br');
			guideSetting.descEl.createEl('br');

			const pathsEl = guideSetting.descEl.createEl('small');
			pathsEl.setText(
				`Searched paths:\n` +
				`  1) ${RemindersDataService.getPluginHelperPath()}\n` +
				`  2) ${RemindersDataService.getGlobalHelperPath()}`
			);
			pathsEl.style.whiteSpace = 'pre-wrap';
			pathsEl.style.opacity = '0.7';
		}

	}

	private renderCleanupSection(containerEl: HTMLElement): void {
		new Setting(containerEl).setName('Cleanup and data').setHeading();
		this.addSectionIntro(
			containerEl,
			'Use when you need to remove the native helper from disk or erase all plugin data stored in this vault. These actions are rare or irreversible.',
		);

		const status: HelperStatus = RemindersDataService.getHelperStatus();

		if (status.executable && status.location) {
			const helperPath =
				status.location === 'plugin'
					? RemindersDataService.getPluginHelperPath()
					: RemindersDataService.getGlobalHelperPath();

			const cleanupDesc =
				status.location === 'plugin'
					? 'Remove the native helper binary from this vault\'s plugin folder. The plugin will fall back to AppleScript.'
					: 'Remove the native helper binary from your global Application Support folder. This affects all vaults on this device.';

			const cleanupLabel =
				status.location === 'plugin'
					? 'Remove helper from this vault'
					: 'Remove helper from this device';

			new Setting(containerEl)
				.setName(cleanupLabel)
				.setDesc(cleanupDesc)
				.addButton(button => button
					.setButtonText('Open folder')
					.onClick(() => {
						try {
							// eslint-disable-next-line @typescript-eslint/no-var-requires
							const electron = require('electron') as { shell: { showItemInFolder: (path: string) => void } };
							electron.shell.showItemInFolder(helperPath);
						} catch {
							new Notice('Could not open the folder.');
						}
					}))
				.addButton(button => button
					.setButtonText('Remove')
					.setWarning()
					.onClick(() => {
						const confirmed = window.confirm(
							`Are you sure you want to remove the native helper from the ${status.location === 'plugin' ? 'plugin folder' : 'global Application Support folder'}?\n\n` +
							'The plugin will fall back to AppleScript until you reinstall the helper.'
						);
						if (!confirmed) return;

						const result = RemindersDataService.removeHelper(status.location!);
						if (result.success) {
							new Notice('Native helper removed. Backend switched to AppleScript.');
							this.plugin.notifySettingsChanged();
						} else {
							new Notice(`Failed to remove helper: ${result.error}`);
						}
						this.display();
					}));
		}

		new Setting(containerEl)
			.setName('Delete all data — Reset')
			.setDesc(
				'Erase all plugin data including settings, cached reminders, and the link registry. ' +
				'Settings will be restored to their defaults. This does not affect your Apple Reminders or notes.'
			)
			.addButton(button => button
				.setButtonText('Delete all data')
				.setWarning()
				.onClick(async () => {
					const confirmed = window.confirm(
						'Are you sure you want to delete all plugin data and reset to defaults?\n\n' +
						'This will erase your settings, cached reminders, and linked-note registry. ' +
						'Your actual Apple Reminders and Obsidian notes are not affected.'
					);
					if (!confirmed) return;

					await this.plugin.deleteAllData();
					new Notice('All plugin data deleted. Settings restored to defaults.');
					this.display();
				}));
	}
}
