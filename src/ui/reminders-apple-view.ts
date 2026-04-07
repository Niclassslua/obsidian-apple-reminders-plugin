import { ItemView, Notice, TFile, WorkspaceLeaf, moment, setIcon } from 'obsidian';
import { RemindersDataService } from '../data/reminders-data.service';
import { RemindersPermissionError } from '../data/errors';
import { ListModel, ReminderModel, SmartListCounts } from '../models/shared.models';
import { Logger } from '../data/logger';
import { PerfTracer, PerfStatus } from '../data/perf-tracer';
import { remapColor, loadListIconSvg } from '../data/list-appearance';
import type AppleRemindersPlugin from '../main';
import type { ListRefreshMode, PriorityColorMode, StartupLoadMode, SyncMode } from '../models/settings.types';
import {
	buildReminderDragPayload,
	toDragReminder,
	writeReminderDragPayload,
} from '../features/drag-drop-payload';
import { createLinkedNote } from '../features/note-creator';
import {
	DEFERRED_LOAD_DELAY_MS,
	NARROW_BREAKPOINT,
	PLUGIN_APPLE_STYLE_ICON_ID,
} from './view-constants';
import {
	applyLazyEmblems,
	applyListCounts,
	buildSidebar,
	renderListRows,
	updateSmartCounts,
	type SidebarContext,
} from './view-sidebar';
import {
	createReminderRowElement as createReminderRow,
	diffReminders as diffRemindersList,
	rebuildReminderRowContent as rebuildReminderRowContentFn,
	reminderChanged as reminderChangedFn,
	renderReminders as renderRemindersList,
	type ReminderListContext,
} from './view-reminder-list';

export const VIEW_TYPE_REMINDERS_APPLE = 'apple-reminders-native-view';

const CTX = 'AppleView';
const IDLE_THRESHOLD_MS = 4000;

interface SyncState {
	isSyncing: boolean;
	lastSuccess: Date | null;
	lastError?: string;
}

export class RemindersAppleView extends ItemView {
	private plugin: AppleRemindersPlugin;

	private rootEl: HTMLElement;
	private sidebarEl: HTMLElement;
	private contentEl_: HTMLElement;

	private smartCardEls: Map<string, HTMLElement> = new Map();
	private listRowEls: Map<string, HTMLElement> = new Map();
	private listSyncIndicatorEls: Map<string, HTMLElement> = new Map();

	private contentTitleEl: HTMLElement;
	private contentCountEl: HTMLElement;
	private headerSyncEl: HTMLElement;
	private perfBannerHostEl: HTMLElement | null = null;
	private perfBannerEl: HTMLElement | null = null;
	private remindersScrollEl: HTMLElement;
	private refreshBtnEl: HTMLElement;

	private lists: ListModel[] = [];
	private smartCounts: SmartListCounts = { today: 0, scheduled: 0, all: 0, flagged: 0, completed: 0 };
	private currentListName: string | null = null;
	private currentListMeta: ListModel | null = null;
	private reminders: ReminderModel[] = [];

	private syncStateMap: Map<string, SyncState> = new Map();
	private reminderRowMap: Map<string, HTMLElement> = new Map();
	private pendingReminders: ReminderModel[] | null = null;
	private lastInteractionAt = 0;
	private idleCheckTimer: number | null = null;
	private selectedReminderIds: string[] = [];
	private selectedReminderIdSet: Set<string> = new Set();
	private lastSelectedReminderId: string | null = null;

	private autoRefreshTimer: number | null = null;
	private listRefreshIntervalTimer: number | null = null;
	private listRefreshInProgress = false;
	private resizeObserver: ResizeObserver | null = null;
	private isNarrow = false;
	private isLoading = false;
	private showingContent = false;
	private isManualRefresh = false;
	private slowLoadEvents = 0;
	private isInitialLoadInProgress = false;
	private hasCompletedInitialLoad = false;
	private manualLoadPlaceholderEl: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: AppleRemindersPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string { return VIEW_TYPE_REMINDERS_APPLE; }
	getDisplayText(): string { return 'Apple Reminders'; }
	getIcon(): string {
		if (this.plugin.settings.pluginIconStyle === 'apple' && this.plugin.appleStyleIconReady) {
			return PLUGIN_APPLE_STYLE_ICON_ID;
		}
		return 'list-checks';
	}

	private getSyncMode(): SyncMode {
		return this.plugin.settings.syncMode ?? 'balanced';
	}

	private getCurrentPriorityColorMode(): PriorityColorMode {
		return this.plugin.settings.defaultPriorityColorMode ?? 'preset';
	}

	private getCacheMode(): string {
		return this.plugin.settings.cacheMode ?? 'off';
	}

	private shouldShowListCounts(): boolean {
		return this.plugin.settings.showListCounts ?? false;
	}

	private shouldShowZeroCounts(): boolean {
		return this.plugin.settings.showZeroListCounts ?? false;
	}

	private getStartupLoadMode(): StartupLoadMode {
		return this.plugin.settings.startupLoadMode ?? 'auto-deferred';
	}

	private getListRefreshMode(): ListRefreshMode {
		return this.plugin.settings.listRefreshMode ?? 'full_sync_only';
	}

	/* ── Lifecycle ── */

	async onOpen() {
		this.addAction('arrow-up-right', 'Open in new window', () => {
			this.plugin.moveViewToPopout();
		});

		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass('ar-apple-wrapper');

		this.rootEl = container.createDiv({ cls: 'ar-apple-root ar-wide' });

		this.buildSidebar();
		this.buildContent();
		this.setupResizeObserver();
		this.setupIdleTracking();

		const mode = this.getStartupLoadMode();

		if (mode === 'immediate') {
			await this.beginInitialLoad();
			return;
		}

		if (mode === 'auto-deferred') {
			this.app.workspace.onLayoutReady(() => {
				window.setTimeout(() => {
					// Skip if the view has been closed before the timeout fired
					const leaf = this.containerEl.closest('.workspace-leaf');
					if (leaf?.hasClass('is-closed')) return;
					void this.beginInitialLoad();
				}, DEFERRED_LOAD_DELAY_MS);
			});
			return;
		}

		// Manual mode
		this.showManualLoadPlaceholder();
	}

	/** Centralized initial load: loadData + startAutoRefresh. Used by immediate, deferred, and manual trigger. */
	async beginInitialLoad(): Promise<void> {
		if (this.isInitialLoadInProgress) return;

		this.isInitialLoadInProgress = true;
		this.removeManualLoadPlaceholder();

		try {
			await this.loadData();
			this.startAutoRefresh();
			this.hasCompletedInitialLoad = true;
		} finally {
			this.isInitialLoadInProgress = false;
		}
	}

	private showManualLoadPlaceholder(): void {
		this.remindersScrollEl.empty();
		const placeholder = this.remindersScrollEl.createDiv({ cls: 'ar-apple-empty ar-manual-load-placeholder' });
		this.manualLoadPlaceholderEl = placeholder;

		const iconEl = placeholder.createSpan();
		setIcon(iconEl, 'list-checks');
		placeholder.createEl('p', { text: 'Apple Reminders is paused on startup.' });
		placeholder.createEl('p', { text: 'Click below to load reminders.', cls: 'ar-manual-load-hint' });

		const btn = placeholder.createEl('button', { text: 'Load reminders' });
		btn.addClass('mod-cta');
		btn.addEventListener('click', () => void this.beginInitialLoad());
	}

	private removeManualLoadPlaceholder(): void {
		if (this.manualLoadPlaceholderEl) {
			this.manualLoadPlaceholderEl.remove();
			this.manualLoadPlaceholderEl = null;
		}
	}

	async onClose() {
		this.stopAutoRefresh();
		this.stopIdleCheck();
		if (this.resizeObserver) {
			this.resizeObserver.disconnect();
			this.resizeObserver = null;
		}
	}

	public restartAutoRefresh() {
		if (this.pendingReminders) {
			this.applyPendingReminders();
		}
		// Re-render list rows so settings that affect sidebar layout (like list counts)
		// are applied when settings change.
		if (this.lists.length > 0) {
			this.renderListRows();
		}
		this.startAutoRefresh();
	}

	/** Called by the plugin when reminders were mutated from linked note checkboxes. */
	public refreshFromExternalMutation(): void {
		if (!this.hasCompletedInitialLoad) return;
		if (!this.currentListName) return;
		void this.fetchRemindersBackground({ forceApply: true, trigger: 'external' });
		void this.loadCountsInBackground();
	}

	/* ── Resize Observer ── */

	private setupResizeObserver() {
		this.resizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const width = entry.contentRect.width;
				const wasNarrow = this.isNarrow;
				this.isNarrow = width < NARROW_BREAKPOINT;

				if (wasNarrow !== this.isNarrow) {
					this.rootEl.removeClass('ar-narrow', 'ar-wide');
					this.rootEl.addClass(this.isNarrow ? 'ar-narrow' : 'ar-wide');

					if (!this.isNarrow) {
						this.showingContent = false;
						this.sidebarEl.style.display = '';
						this.contentEl_.style.display = '';
					} else {
						this.sidebarEl.style.display = this.showingContent ? 'none' : '';
						this.contentEl_.style.display = this.showingContent ? '' : 'none';
					}
				}
			}
		});
		this.resizeObserver.observe(this.rootEl);
	}

	/* ── Idle Tracking ── */

	private setupIdleTracking() {
		const markActive = () => { this.lastInteractionAt = Date.now(); };
		this.remindersScrollEl.addEventListener('scroll', markActive, { passive: true });
		this.remindersScrollEl.addEventListener('click', markActive);
		this.remindersScrollEl.addEventListener('keydown', markActive);
		this.remindersScrollEl.addEventListener('mousemove', markActive, { passive: true });
		this.rootEl.addEventListener('pointerdown', markActive);
	}

	private isUserIdle(): boolean {
		return Date.now() - this.lastInteractionAt > IDLE_THRESHOLD_MS;
	}

	private startIdleCheck() {
		if (this.idleCheckTimer !== null) return;
		this.idleCheckTimer = window.setInterval(() => {
			if (this.isUserIdle() && this.pendingReminders) {
				this.applyPendingReminders();
			}
		}, 1000);
	}

	private stopIdleCheck() {
		if (this.idleCheckTimer !== null) {
			window.clearInterval(this.idleCheckTimer);
			this.idleCheckTimer = null;
		}
	}

	private applyPendingReminders() {
		if (!this.pendingReminders) return;
		const pending = this.pendingReminders;
		this.pendingReminders = null;
		this.contentCountEl.setText(String(pending.length));
		this.diffReminders(pending);
		if (!this.pendingReminders) {
			this.stopIdleCheck();
		}
	}

	/* ── Sync State ── */

	private setSyncing(listName: string, syncing: boolean) {
		let state = this.syncStateMap.get(listName);
		if (!state) {
			state = { isSyncing: false, lastSuccess: null };
			this.syncStateMap.set(listName, state);
		}
		state.isSyncing = syncing;
		if (!syncing) state.lastSuccess = new Date();
		this.updateSyncIndicator(listName);
	}

	private isSyncing(listName: string): boolean {
		return this.syncStateMap.get(listName)?.isSyncing ?? false;
	}

	private updateSyncIndicator(listName: string) {
		const syncing = this.isSyncing(listName);

		const indicatorEl = this.listSyncIndicatorEls.get(listName);
		if (indicatorEl) {
			indicatorEl.toggleClass('ar-syncing-active', syncing);
		}

		if (listName === this.currentListName && this.headerSyncEl) {
			this.headerSyncEl.toggleClass('ar-syncing-active', syncing);
		}
	}

	/* ── Sidebar ── */

	private getSidebarContext(): SidebarContext {
		return {
			plugin: this.plugin,
			app: this.app,
			lists: this.lists,
			currentListName: this.currentListName,
			smartCounts: this.smartCounts,
			listRowEls: this.listRowEls,
			listSyncIndicatorEls: this.listSyncIndicatorEls,
			smartCardEls: this.smartCardEls,
			refreshBtnEl: this.refreshBtnEl,
			sidebarEl: this.sidebarEl,
			onListSelected: (name) => this.onListSelected(name),
			onListDragStart: (evt, list) => this.onListDragStart(evt, list),
			onRefresh: async () => {
				if (this.getStartupLoadMode() === 'manual' && !this.hasCompletedInitialLoad) {
					void this.beginInitialLoad();
					return;
				}
				if (!this.currentListName || this.isLoading || this.isManualRefresh) return;
				this.isManualRefresh = true;
				this.refreshBtnEl?.addClass('ar-refreshing');
				try {
					await PerfTracer.measureAsync(
						{
							context: CTX,
							name: 'manualRefresh',
							category: 'ui',
							meta: { listName: this.currentListName, syncMode: this.getSyncMode() },
						},
						async () => {
							if (this.getListRefreshMode() === 'on_refresh') {
								await this.refreshListsFromBackend();
							}
							await Promise.all([
								this.fetchRemindersBackground(),
								this.loadCountsInBackground(),
							]);
						},
					);
				} finally {
					this.isManualRefresh = false;
					this.refreshBtnEl?.removeClass('ar-refreshing');
				}
			},
			isSyncing: (name) => this.isSyncing(name),
			shouldShowListCounts: () => this.shouldShowListCounts(),
			shouldShowZeroCounts: () => this.shouldShowZeroCounts(),
			getListRefreshMode: () => this.getListRefreshMode(),
			getStartupLoadMode: () => this.getStartupLoadMode(),
			hasCompletedInitialLoad: this.hasCompletedInitialLoad,
			beginInitialLoad: () => this.beginInitialLoad(),
			setListIcon: (el, emblem) => this.setListIcon(el, emblem),
		};
	}

	private buildSidebar() {
		const ctx = this.getSidebarContext();
		this.sidebarEl = buildSidebar(this.rootEl, ctx);
		this.refreshBtnEl = ctx.refreshBtnEl!;
	}

	private renderListRows() {
		renderListRows(this.getSidebarContext());
	}

	private async setListIcon(el: HTMLElement, emblem: string | undefined) {
		const svg = await loadListIconSvg(this.app, this.plugin.manifest.id, emblem);
		el.innerHTML = svg;
	}

	private applyLazyEmblems(emblems: Record<string, string>) {
		applyLazyEmblems(this.getSidebarContext(), emblems);
	}

	private applyListCounts(counts: Record<string, number>) {
		applyListCounts(this.getSidebarContext(), counts);
	}

	private updateSmartCounts() {
		updateSmartCounts(this.getSidebarContext());
	}

	/* ── Content Panel ── */

	private buildContent() {
		this.contentEl_ = this.rootEl.createDiv({ cls: 'ar-apple-content' });

		const backBtn = this.contentEl_.createDiv({ cls: 'ar-back-btn' });
		const backIcon = backBtn.createSpan();
		setIcon(backIcon, 'chevron-left');
		backBtn.createSpan({ text: 'Lists' });
		backBtn.addEventListener('click', () => this.navigateToSidebar());

		const header = this.contentEl_.createDiv({ cls: 'ar-content-header' });

		const leftGroup = header.createDiv({ cls: 'ar-content-header-left' });
		this.contentTitleEl = leftGroup.createDiv({ cls: 'ar-content-title' });
		this.contentTitleEl.setText('Select a list');

		this.headerSyncEl = leftGroup.createDiv({ cls: 'ar-header-sync-indicator' });
		this.headerSyncEl.createDiv({ cls: 'ar-mini-spinner' });

		this.contentCountEl = header.createDiv({ cls: 'ar-content-count' });

		this.perfBannerHostEl = this.contentEl_.createDiv({ cls: 'ar-perf-banner-host' });

		this.remindersScrollEl = this.contentEl_.createDiv({ cls: 'ar-reminders-scroll' });
	}

	/* ── Narrow mode navigation ── */

	private navigateToContent() {
		if (!this.isNarrow) return;
		this.showingContent = true;
		this.sidebarEl.style.display = 'none';
		this.contentEl_.style.display = '';
	}

	private navigateToSidebar() {
		if (!this.isNarrow) return;
		this.showingContent = false;
		this.sidebarEl.style.display = '';
		this.contentEl_.style.display = 'none';
	}

	/* ── Data Loading (progressive) ── */

	private async loadData() {
		const wallStart = performance.now();
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'loadData',
			category: 'ui',
		});
		let status: PerfStatus = 'ok';

		try {
			// Ensure cache has been hydrated from disk before first load (avoids empty list on restart).
			await RemindersDataService.whenCacheReady();

			// If a cache snapshot is available and caching is enabled, render lists immediately
			// from the snapshot for a true cache-first first paint. The later data load will
			// refresh counts and other metadata.
			const cacheSettings = RemindersDataService.getSettings();
			const cacheMode = cacheSettings.cacheMode ?? 'off';
			if (cacheMode !== 'off' && this.lists.length === 0) {
				const snapshot = RemindersDataService.getCacheSnapshot();
				if (snapshot?.lists?.length) {
					this.lists = snapshot.lists;
					this.renderListRows();
				}
			}

			const { lists, listCounts, smart } = await interaction.step('getListsWithCountsAndSmart', 'data', () =>
				RemindersDataService.getListsWithCountsAndSmart(),
			);

			this.lists = lists;
			this.renderListRows();

			// Lazy emblem load: fetch icons in background and update list row icons when ready
			const showListIcons = this.plugin.settings.showListIcons !== false;
			const iconsLazy = this.plugin.settings.listIconsLoadMode === 'lazy';
			if (showListIcons && iconsLazy) {
				RemindersDataService.getEmblemMap().then((emblems) => {
					if (Object.keys(emblems).length === 0) return;
					this.applyLazyEmblems(emblems);
					RemindersDataService.mergeEmblemsIntoCache(emblems);
				}).catch(() => { /* ignore */ });
			}

			// Apply per-list counts from the combined payload
			if (listCounts && Object.keys(listCounts).length > 0) {
				this.applyListCounts(listCounts);
			}

			// Apply smart list counts from the combined payload
			if (smart) {
				this.smartCounts = smart;
				this.updateSmartCounts();
			}

			const saved = this.plugin.settings.selectedList;
			const match = this.lists.find((l) => l.name === saved);
			const selected = match ? match.name : (this.lists[0]?.name ?? null);

			if (selected) {
				await interaction.step('selectInitialList', 'ui', () => this.onListSelected(selected));
			}
		} catch (error) {
			status = 'error';
			Logger.error(CTX, 'loadData failed', error);
			if (error instanceof RemindersPermissionError) {
				this.showPermissionError(error.message);
			}
		} finally {
			interaction.end(status);
			const totalMs = performance.now() - wallStart;
			if (status === 'ok') {
				this.maybeShowCacheSuggestion({
					phase: 'lists',
					totalMs,
					listCount: this.lists.length,
				});
				void this.plugin.persistCacheSnapshot();
			}
		}
	}

	private maybeShowCacheSuggestion(args: { phase: 'lists' | 'reminders'; totalMs: number; listCount?: number; reminderCount?: number }) {
		const cacheMode = this.getCacheMode();
		if (cacheMode !== 'off') return;
		if (this.plugin.settings.cacheSuggestionSuppressed) return;
		if (!this.perfBannerHostEl) return;
		if (this.perfBannerEl) return;

		const { totalMs, listCount = this.lists.length, reminderCount = this.reminders.length } = args;

		const isSlow = totalMs >= 2000;
		const isVeryLarge = (reminderCount || this.smartCounts.all) > 1000 || listCount > 200;

		if (!isSlow && !isVeryLarge) return;

		if (isSlow) {
			this.slowLoadEvents += 1;
		}

		if (!isVeryLarge && this.slowLoadEvents < 2) return;

		const banner = this.perfBannerHostEl.createDiv({ cls: 'ar-perf-banner' });
		this.perfBannerEl = banner;

		const text = banner.createDiv({ cls: 'ar-perf-banner-text' });
		text.createEl('p', {
			text: 'Apple Reminders is loading slowly. This can happen with very large reminder collections or when your Mac is under heavy load.',
		});
		text.createEl('p', {
			text: 'You can cache reminder data to disk inside this vault to make opening lists faster.',
		});

		const actions = banner.createDiv({ cls: 'ar-perf-banner-actions' });

		const primary = actions.createEl('button', {
			text: 'Enable cache (lists only)',
		});
		primary.addClass('ar-perf-banner-primary');
		primary.addEventListener('click', async () => {
			this.plugin.settings.cacheMode = 'lists';
			await this.plugin.saveSettings();
			this.hideCacheSuggestionBanner();
		});

		const more = actions.createEl('button', {
			text: 'More options…',
		});
		more.addClass('ar-perf-banner-secondary');
		more.addEventListener('click', () => {
			const anyApp = this.app as any;
			if (anyApp?.setting?.open) {
				anyApp.setting.open();
			}
			if (anyApp?.setting?.openTabById) {
				anyApp.setting.openTabById(this.plugin.manifest.id);
			}
		});

		const never = actions.createEl('button', {
			text: "Don't ask again",
		});
		never.addClass('ar-perf-banner-secondary');
		never.addEventListener('click', async () => {
			this.plugin.settings.cacheSuggestionSuppressed = true;
			await this.plugin.saveSettings();
			this.hideCacheSuggestionBanner();
		});
	}

	private hideCacheSuggestionBanner() {
		if (this.perfBannerEl) {
			this.perfBannerEl.remove();
			this.perfBannerEl = null;
		}
	}

	/**
	 * Re-fetch list metadata (names, colors, order) from Apple Reminders, update view and cache.
	 * Skips if a list refresh is already in progress. Call persistCacheSnapshot after this.
	 */
	private async refreshListsFromBackend(): Promise<boolean> {
		if (this.listRefreshInProgress) return false;
		this.listRefreshInProgress = true;
		try {
			const { lists, listCounts, smart } = await RemindersDataService.getListsWithCountsAndSmart(true);
			this.lists = lists;
			this.renderListRows();
			if (listCounts && Object.keys(listCounts).length > 0) this.applyListCounts(listCounts);
			if (smart) {
				this.smartCounts = smart;
				this.updateSmartCounts();
			}

			// For lazy icons, explicitly refresh emblems from AppleScript so that list icons
			// reflect any changes made in the Reminders app since the last load. Await this so
			// that a subsequent cache persist includes the updated emblems.
			const showListIcons = this.plugin.settings.showListIcons !== false;
			const iconsLazy = this.plugin.settings.listIconsLoadMode === 'lazy';
			if (showListIcons && iconsLazy) {
				try {
					const emblems = await RemindersDataService.getEmblemMap(true);
					if (Object.keys(emblems).length > 0) {
						this.applyLazyEmblems(emblems);
						RemindersDataService.mergeEmblemsIntoCache(emblems);
					}
				} catch {
					// Ignore emblem failures; list metadata is still usable without icons.
				}
			}

			if (this.currentListName) {
				this.currentListMeta = this.lists.find((l) => l.name === this.currentListName) ?? null;
				this.updateContentHeader();
			}
			void this.plugin.persistCacheSnapshot();
			return true;
		} catch (e) {
			Logger.error(CTX, 'refreshListsFromBackend failed', e);
			return false;
		} finally {
			this.listRefreshInProgress = false;
		}
	}

	/** Full sync: re-fetch lists, then counts and current list reminders. Callable from command or UI. */
	public async runFullSync(): Promise<void> {
		if (this.getStartupLoadMode() === 'manual' && !this.hasCompletedInitialLoad) {
			void this.beginInitialLoad();
			return;
		}
		if (this.isLoading || this.listRefreshInProgress) return;
		this.refreshBtnEl?.addClass('ar-refreshing');
		try {
			await this.refreshListsFromBackend();
			await Promise.all([
				this.fetchRemindersBackground({ forceRefresh: true }),
				this.loadCountsInBackground(),
			]);
		} finally {
			this.refreshBtnEl?.removeClass('ar-refreshing');
		}
	}

	private async loadCountsInBackground() {
		if (!this.shouldShowListCounts()) {
			return;
		}

		const [listCountsResult, smartResult] = await Promise.allSettled([
			RemindersDataService.getListCounts(),
			RemindersDataService.getSmartListCounts(),
		]);

		if (listCountsResult.status === 'fulfilled') {
			this.applyListCounts(listCountsResult.value);
		}

		if (smartResult.status === 'fulfilled') {
			this.smartCounts = smartResult.value;
			this.updateSmartCounts();
		}

		// Persist any updated cache snapshot that may now include list counts.
		void this.plugin.persistCacheSnapshot();
	}

	private async onListSelected(listName: string) {
		this.currentListName = listName;
		this.clearReminderSelection();
		this.plugin.settings.selectedList = listName;
		this.plugin.saveSettings();

		this.listRowEls.forEach((el, name) => {
			el.toggleClass('ar-active', name === listName);
		});

		this.currentListMeta = this.lists.find((l) => l.name === listName) ?? null;
		this.updateContentHeader();
		this.navigateToContent();

		this.pendingReminders = null;
		this.reminderRowMap.clear();
		const settings = RemindersDataService.getSettings();
		const cacheMode = settings.cacheMode ?? 'off';
		const snapshot = RemindersDataService.getCacheSnapshot();
		const cachedReminders =
			cacheMode === 'full' ? snapshot?.remindersByListName?.[listName] ?? null : null;

		if (cachedReminders) {
			this.reminders = cachedReminders;
			this.remindersScrollEl.empty();
			this.renderReminders(this.reminders);
			this.contentCountEl.setText(String(this.reminders.length));
			// Revalidate in the background so the UI is immediately responsive while data stays fresh.
			void this.fetchRemindersBackground({ forceRefresh: true });
		} else {
			this.reminders = [];
			await this.fetchReminders();
		}
	}

	private updateContentHeader() {
		const meta = this.currentListMeta;
		this.contentTitleEl.empty();
		this.contentCountEl.empty();

		if (!meta) return;

		const color = remapColor(meta.color);
		this.contentTitleEl.setText(meta.name);
		this.contentTitleEl.style.color = color;
		this.contentCountEl.style.color = color;

		if (this.headerSyncEl) {
			this.headerSyncEl.toggleClass('ar-syncing-active', this.isSyncing(meta.name));
		}
	}

	/* ── Initial Fetch (shows full loading spinner) ── */

	private async fetchReminders() {
		if (!this.currentListName || this.isLoading) return;
		const listName = this.currentListName;
		const wallStart = performance.now();
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'fetchReminders',
			category: 'ui',
			meta: { listName, mode: 'initial' },
		});
		let status: PerfStatus = 'ok';

		this.isLoading = true;

		this.remindersScrollEl.empty();
		this.reminderRowMap.clear();
		this.remindersScrollEl.createDiv({ cls: 'ar-apple-loading' }).createDiv({ cls: 'ar-spinner' });

		try {
			this.reminders = await interaction.step('getReminders', 'data', () =>
				RemindersDataService.getReminders(this.currentListName!),
			);

			this.contentCountEl.setText(String(this.reminders.length));
			await interaction.step('renderReminders', 'ui', async () => {
				this.renderReminders(this.reminders);
			});
		} catch (error) {
			this.remindersScrollEl.empty();
			this.reminderRowMap.clear();
			if (error instanceof RemindersPermissionError) {
				this.showPermissionError(error.message);
			} else {
				const errEl = this.remindersScrollEl.createDiv({ cls: 'ar-apple-error' });
				const errIcon = errEl.createSpan();
				setIcon(errIcon, 'alert-triangle');
				errEl.createEl('p', { text: (error as Error).message });
			}
			Logger.error(CTX, `fetchReminders failed for "${this.currentListName}"`, error);
			status = 'error';
		} finally {
			this.isLoading = false;
			interaction.end(status);
			const totalMs = performance.now() - wallStart;
			if (status === 'ok') {
				this.maybeShowCacheSuggestion({
					phase: 'reminders',
					totalMs,
					reminderCount: this.reminders.length,
				});
				void this.plugin.persistCacheSnapshot();
			}
		}
	}

	/* ── Background Fetch (subtle, non-disruptive) ── */

	private async fetchRemindersBackground(options?: {
		forceApply?: boolean;
		trigger?: 'manual' | 'auto' | 'external';
		/** Bypass full-cache snapshot for this list so reordering and external edits are visible. */
		forceRefresh?: boolean;
	}) {
		const listName = this.currentListName;
		if (!listName || this.isLoading || this.isSyncing(listName)) return;
		const forceApply = options?.forceApply === true;
		const trigger = options?.trigger ?? (this.isManualRefresh ? 'manual' : 'auto');
		const forceRefreshReminders =
			options?.forceRefresh === true ||
			forceApply ||
			trigger === 'external' ||
			trigger === 'manual';

		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'fetchRemindersBackground',
			category: 'ui',
			meta: {
				listName,
				syncMode: this.getSyncMode(),
				trigger,
				forceApply,
				forceRefreshReminders,
			},
		});
		let status: PerfStatus = 'ok';

		this.setSyncing(listName, true);

		try {
			const newReminders = await interaction.step('getReminders', 'data', () =>
				RemindersDataService.getReminders(listName, { forceRefresh: forceRefreshReminders }),
			);

			if (listName !== this.currentListName) return;

			const mode = this.getSyncMode();

			if (mode === 'balanced' && !forceApply && !this.isUserIdle()) {
				await interaction.step('queuePendingReminders', 'ui', async () => {
					this.pendingReminders = newReminders;
					this.startIdleCheck();
				});
			} else {
				await interaction.step('applyNewReminders', 'ui', async () => {
					this.contentCountEl.setText(String(newReminders.length));
					this.diffReminders(newReminders);
				});
			}
		} catch (error) {
			status = 'error';
			Logger.error(CTX, `Background refresh failed for "${listName}"`, error);
			const state = this.syncStateMap.get(listName);
			if (state) state.lastError = (error as Error).message;
		} finally {
			if (listName === this.currentListName || this.syncStateMap.has(listName)) {
				this.setSyncing(listName, false);
			}
			interaction.end(status);
		}
	}

	/* ── Render Helpers ── */

	private getReminderListContext(): ReminderListContext {
		return {
			selectedReminderIdSet: this.selectedReminderIdSet,
			currentListMeta: this.currentListMeta,
			getCurrentPriorityColorMode: () => this.getCurrentPriorityColorMode(),
			onReminderRowClick: (evt, reminder) => this.onReminderRowClick(evt, reminder),
			onReminderRowDragStart: (evt, reminder) => this.onReminderRowDragStart(evt, reminder),
			onToggleReminder: (reminder, row, checkbox) => this.onToggleReminder(reminder, row, checkbox),
			clearReminderSelection: () => this.clearReminderSelection(),
			getLinkedReminderIds: () => this.plugin.linkRegistry?.getAllLinkedReminderIds() ?? new Set(),
			onCreateLinkedNote: (reminder) => this.onCreateLinkedNote(reminder),
			onOpenLinkedNote: (reminder) => this.onOpenLinkedNote(reminder),
		};
	}

	private createReminderRowElement(reminder: ReminderModel): HTMLElement {
		return createReminderRow(reminder, this.getReminderListContext());
	}

	private renderReminders(reminders: ReminderModel[]) {
		renderRemindersList(
			this.remindersScrollEl,
			this.reminderRowMap,
			reminders,
			this.getReminderListContext(),
			(r) => this.createReminderRowElement(r),
			() => this.clearReminderSelection(),
		);
	}

	/* ── Diff-Based Update ── */

	private diffReminders(newReminders: ReminderModel[]) {
		const ctx = this.getReminderListContext();
		diffRemindersList(
			this.remindersScrollEl,
			this.reminderRowMap,
			this.reminders,
			newReminders,
			(r) => this.createReminderRowElement(r),
			reminderChangedFn,
			(row, reminder) => rebuildReminderRowContentFn(row, reminder, ctx),
			(r) => { this.reminders = r; },
			(r) => this.renderReminders(r),
		);
	}

	private clearReminderSelection() {
		this.selectedReminderIds = [];
		this.selectedReminderIdSet.clear();
		this.lastSelectedReminderId = null;
		this.refreshReminderSelectionClasses();
	}

	private setReminderSelection(ids: string[], lastSelected: string | null) {
		const deduped = Array.from(new Set(ids.filter(Boolean)));
		this.selectedReminderIds = deduped;
		this.selectedReminderIdSet = new Set(deduped);
		this.lastSelectedReminderId = lastSelected;
		this.refreshReminderSelectionClasses();
	}

	private refreshReminderSelectionClasses() {
		for (const [id, row] of this.reminderRowMap) {
			row.toggleClass('is-selected', this.selectedReminderIdSet.has(id));
		}
	}

	private getSelectedRemindersInOrder(): ReminderModel[] {
		if (this.selectedReminderIdSet.size === 0) return [];
		return this.reminders.filter((reminder) => this.selectedReminderIdSet.has(reminder.id));
	}

	private onReminderRowClick(evt: MouseEvent, reminder: ReminderModel) {
		const target = evt.target as HTMLElement | null;
		if (target?.closest('.ar-circle-checkbox')) return;

		const isRange = evt.shiftKey && this.lastSelectedReminderId;
		const isToggle = evt.metaKey || evt.ctrlKey;

		if (isRange) {
			const anchor = this.reminders.findIndex((item) => item.id === this.lastSelectedReminderId);
			const current = this.reminders.findIndex((item) => item.id === reminder.id);
			if (anchor >= 0 && current >= 0) {
				const from = Math.min(anchor, current);
				const to = Math.max(anchor, current);
				const range = this.reminders.slice(from, to + 1).map((item) => item.id);
				this.setReminderSelection(range, reminder.id);
				return;
			}
		}

		if (isToggle) {
			const next = new Set(this.selectedReminderIds);
			if (next.has(reminder.id)) {
				next.delete(reminder.id);
			} else {
				next.add(reminder.id);
			}
			this.setReminderSelection(Array.from(next), reminder.id);
			return;
		}

		this.setReminderSelection([reminder.id], reminder.id);
	}

	private onReminderRowDragStart(evt: DragEvent, reminder: ReminderModel) {
		if (!this.currentListName) return;
		if (!this.selectedReminderIdSet.has(reminder.id)) {
			this.setReminderSelection([reminder.id], reminder.id);
		}

		const selected = this.getSelectedRemindersInOrder();
		const reminders = (selected.length > 0 ? selected : [reminder]).map((item) => toDragReminder(item, this.currentListName!));
		const payload = buildReminderDragPayload(reminders, {
			listName: this.currentListName,
			source: 'reminder-row',
		});
		writeReminderDragPayload(evt, payload);

		if (evt.dataTransfer && evt.currentTarget instanceof HTMLElement) {
			evt.dataTransfer.setDragImage(evt.currentTarget, 12, 12);
		}
	}

	private onListDragStart(evt: DragEvent, list: ListModel) {
		const reminders = list.name === this.currentListName
			? this.reminders.map((item) => toDragReminder(item, list.name))
			: [];
		const payload = buildReminderDragPayload(reminders, {
			listName: list.name,
			source: 'list-row',
		});
		writeReminderDragPayload(evt, payload);
	}

	private async onToggleReminder(reminder: ReminderModel, row: HTMLElement, checkbox: HTMLElement) {
		checkbox.addClass('ar-toggling');
		this.lastInteractionAt = Date.now();

		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'onToggleReminder',
			category: 'ui',
			meta: {
				reminderName: reminder.name,
				listName: this.currentListMeta?.name,
			},
		});
		let status: PerfStatus = 'ok';

		try {
			const updated = await interaction.step('toggleReminderDoneStatus', 'data', () =>
				RemindersDataService.toggleReminderDoneStatus(
					this.currentListMeta!.name,
					reminder.name,
				),
			);
			reminder.completed = updated.completed;

			await interaction.step('applyToggleToUI', 'ui', async () => {
				if (reminder.completed) {
					checkbox.addClass('is-checked');
					row.addClass('is-completing');
					setTimeout(() => {
						row.remove();
						this.reminderRowMap.delete(reminder.id);
						const count = parseInt(this.contentCountEl.getText()) - 1;
						this.contentCountEl.setText(String(Math.max(0, count)));
						this.updateListCount(this.currentListName!, -1);
					}, 600);
				} else {
					checkbox.removeClass('is-checked');
					row.removeClass('is-completed');
				}
			});
		} catch (err) {
			status = 'error';
			Logger.error(CTX, `Toggle failed for "${reminder.name}"`, err);
		} finally {
			checkbox.removeClass('ar-toggling');
			interaction.end(status);
		}
	}

	private onCreateLinkedNote(reminder: ReminderModel) {
		if (!this.currentListName) return;
		const dragReminder = toDragReminder(reminder, this.currentListName);
		void createLinkedNote(this.plugin, dragReminder);
	}

	private onOpenLinkedNote(reminder: ReminderModel) {
		const entry = this.plugin.linkRegistry?.getByReminderId(reminder.id);
		if (!entry) {
			new Notice('Linked note not found.');
			return;
		}
		const file = this.app.vault.getAbstractFileByPath(entry.notePath);
		if (!(file instanceof TFile)) {
			new Notice('Linked note file no longer exists.');
			this.plugin.linkRegistry?.unregister(reminder.id);
			return;
		}
		const leaf = this.app.workspace.getLeaf('tab');
		void leaf.openFile(file);
	}

	private updateListCount(listName: string, delta: number) {
		const showCounts = this.shouldShowListCounts();
		const showZero = this.shouldShowZeroCounts();

		const list = this.lists.find((l) => l.name === listName);
		if (list && list.reminderCount != null) {
			list.reminderCount = Math.max(0, list.reminderCount + delta);
			const rowEl = this.listRowEls.get(listName);
			const countEl = rowEl?.querySelector('.ar-list-count') as HTMLElement | null;
			if (countEl && showCounts) {
				if (list.reminderCount > 0 || showZero) {
					countEl.setText(String(list.reminderCount));
				} else {
					countEl.setText('');
				}
			}
		}
	}

	/* ── Error States ── */

	private showPermissionError(message: string) {
		this.remindersScrollEl.empty();
		this.reminderRowMap.clear();
		const el = this.remindersScrollEl.createDiv({ cls: 'ar-apple-error ar-apple-permission' });
		const icon = el.createSpan();
		setIcon(icon, 'shield-alert');
		el.createEl('p', { text: message });
		el.createEl('small', {
			text: 'Go to System Settings → Privacy & Security → Automation and allow Obsidian to control Reminders.',
		});
	}

	/* ── Auto-refresh ── */

	private startAutoRefresh() {
		this.stopAutoRefresh();
		const mode = this.getSyncMode();

		const baseMs = RemindersDataService.getSettings().autoRefreshTime * 1000;

		if (mode === 'calm') {
			const ms = Math.max(baseMs, 120_000);
			this.autoRefreshTimer = window.setInterval(() => {
				this.loadCountsInBackground();
			}, ms);
			this.startListRefreshInterval();
			return;
		}

		// For balanced/live modes, back off slightly when refreshes take longer,
		// but keep logic simple to avoid extra state.
		const ms = Math.max(baseMs, 30_000);
		this.autoRefreshTimer = window.setInterval(async () => {
			if (!this.currentListName || this.isLoading) return;

			// In balanced mode, prefer to refresh when the user is idle.
			if (mode === 'balanced' && !this.isUserIdle()) {
				return;
			}

			if (this.getListRefreshMode() === 'on_refresh') {
				await this.refreshListsFromBackend();
			}
			await this.fetchRemindersBackground();
			this.loadCountsInBackground();
		}, ms);
		// Separate timer for list metadata when mode is "interval"
		this.startListRefreshInterval();
	}

	private stopAutoRefresh() {
		if (this.autoRefreshTimer !== null) {
			window.clearInterval(this.autoRefreshTimer);
			this.autoRefreshTimer = null;
		}
		this.stopListRefreshInterval();
	}

	private startListRefreshInterval() {
		this.stopListRefreshInterval();
		if (this.getListRefreshMode() !== 'interval') return;
		const minutes = Math.max(5, Math.min(60, this.plugin.settings.listRefreshIntervalMinutes ?? 10));
		const ms = minutes * 60 * 1000;
		this.listRefreshIntervalTimer = window.setInterval(async () => {
			if (this.listRefreshInProgress || this.isLoading) return;
			await this.refreshListsFromBackend();
			this.loadCountsInBackground();
		}, ms);
	}

	private stopListRefreshInterval() {
		if (this.listRefreshIntervalTimer !== null) {
			window.clearInterval(this.listRefreshIntervalTimer);
			this.listRefreshIntervalTimer = null;
		}
	}
}
