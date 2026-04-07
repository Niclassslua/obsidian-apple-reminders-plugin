import type { IconWeight } from './shared.models';

export type OpenMode = 'sidebar' | 'tab' | 'window';
export type PriorityColorMode = 'preset' | 'accent';
export type SyncMode = 'calm' | 'balanced' | 'live';
export type CacheMode = 'off' | 'lists' | 'full';
export type BackendMode = 'applescript' | 'native' | 'auto';
export type StartupLoadMode = 'auto-deferred' | 'manual' | 'immediate';
export type ListIconsLoadMode = 'eager' | 'lazy';
export type ListRefreshMode = 'full_sync_only' | 'on_refresh' | 'interval';
export type DropFormat = 'inline_checkbox' | 'embedded_card' | 'plain_text' | 'always_ask';
export type EmbeddedCardStyle = 'markdown' | 'apple';
export type ReminderSyncDirection = 'bidirectional' | 'obsidian_to_reminders' | 'reminders_to_obsidian';
export type CompletedReminderBehavior = 'keep' | 'remove';
/** Ribbon + workspace tab icon: Lucide default vs bundled Apple Reminders artwork. */
export type PluginIconStyle = 'default' | 'apple';
export type LinkedNoteDisplayMode = 'card' | 'banner';

export interface AppleRemindersPluginSettings {
	autoRefreshTime: number;
	debugMode: boolean;
	performanceProfilingEnabled: boolean;
	selectedList: string;
	defaultOpenMode: OpenMode;
	defaultPriorityColorMode: PriorityColorMode;
	priorityColorModeByList: Record<string, PriorityColorMode>;
	syncMode: SyncMode;
	iconWeight: IconWeight;
	cacheMode: CacheMode;
	cacheSuggestionSuppressed: boolean;
	backendMode: BackendMode;
	showListCounts: boolean;
	showZeroListCounts: boolean;
	showListIcons: boolean;
	listIconsLoadMode: ListIconsLoadMode;
	startupLoadMode: StartupLoadMode;
	listRefreshMode: ListRefreshMode;
	listRefreshIntervalMinutes: number;
	defaultDropFormat: DropFormat;
	embeddedCardStyle: EmbeddedCardStyle;
	reminderSyncDirection: ReminderSyncDirection;
	completedReminderBehavior: CompletedReminderBehavior;
	pluginIconStyle: PluginIconStyle;
	linkedNoteFolderByList: Record<string, string>;
	linkedNoteDefaultFolder: string;
	linkedNoteDisplayMode: LinkedNoteDisplayMode;
}

export const DEFAULT_SETTINGS: AppleRemindersPluginSettings = {
	autoRefreshTime: 60,
	debugMode: false,
	performanceProfilingEnabled: false,
	selectedList: '',
	defaultOpenMode: 'sidebar',
	defaultPriorityColorMode: 'preset',
	priorityColorModeByList: {},
	syncMode: 'balanced',
	iconWeight: 'regular',
	cacheMode: 'off',
	cacheSuggestionSuppressed: false,
	backendMode: 'auto',
	showListCounts: true,
	showZeroListCounts: true,
	showListIcons: true,
	listIconsLoadMode: 'eager',
	startupLoadMode: 'auto-deferred',
	listRefreshMode: 'full_sync_only',
	listRefreshIntervalMinutes: 10,
	defaultDropFormat: 'inline_checkbox',
	embeddedCardStyle: 'markdown',
	reminderSyncDirection: 'bidirectional',
	completedReminderBehavior: 'keep',
	pluginIconStyle: 'default',
	linkedNoteFolderByList: {},
	linkedNoteDefaultFolder: '',
	linkedNoteDisplayMode: 'banner',
};
