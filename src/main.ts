import { Notice, Plugin, TFile, addIcon, setIcon } from 'obsidian';
import { RemindersDataService } from './data/reminders-data.service';
import { DEFAULT_SETTINGS } from './models/settings.types';
import type { AppleRemindersPluginSettings } from './models/settings.types';
import { RemindersSettingTab } from './ui/settings';
import { RemindersAppleView, VIEW_TYPE_REMINDERS_APPLE } from './ui/reminders-apple-view';
import { PLUGIN_APPLE_STYLE_ICON_ID } from './ui/view-constants';
import { Logger } from './data/logger';
import { PerfTracer } from './data/perf-tracer';
import { FileCacheStore } from './data/file-cache-store';
import { LinkRegistry } from './data/link-registry';
import { ReminderLinkManager } from './features/reminder-link-manager';
import { parseLinkedReminderRefs, REMINDER_CODE_BLOCK_LANG } from './features/reminder-markdown';

const CTX = 'Plugin';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
	let binary = '';
	const bytes = new Uint8Array(buffer);
	for (let i = 0; i < bytes.byteLength; i++) {
		binary += String.fromCharCode(bytes[i]!);
	}
	return window.btoa(binary);
}

export default class AppleRemindersPlugin extends Plugin {
	settings: AppleRemindersPluginSettings;

	statusBar: HTMLElement;
	/** Set when `icons/reminders_icon.png` was read and registered for tab/ribbon use. */
	appleStyleIconReady = false;

	private cacheStore: FileCacheStore | null = null;
	linkRegistry: LinkRegistry | null = null;
	private reminderLinkManager: ReminderLinkManager | null = null;
	private ribbonIconEl: HTMLElement | null = null;

	private applyRibbonPngIcon(el: HTMLElement) {
		const iconPath = `${this.app.vault.configDir}/plugins/${this.manifest.id}/icons/reminders_icon.png`;
		const adapter = this.app.vault.adapter as any;
		const resourcePath =
			adapter && typeof adapter.getResourcePath === 'function'
				? adapter.getResourcePath(iconPath)
				: iconPath;

		el.empty();

		const img = el.createEl('img');
		img.src = resourcePath;
		img.alt = 'Apple Reminders';
		img.width = 18;
		img.height = 18;
		img.style.objectFit = 'contain';
		img.style.display = 'block';
		img.style.margin = '0 auto';
		img.style.pointerEvents = 'none';
	}

	private refreshRibbonIcon() {
		if (!this.ribbonIconEl) return;
		if (this.settings.pluginIconStyle === 'apple' && this.appleStyleIconReady) {
			this.applyRibbonPngIcon(this.ribbonIconEl);
		} else {
			this.ribbonIconEl.empty();
			setIcon(this.ribbonIconEl, 'list-checks');
		}
	}

	private async registerAppleStyleIconFromPng(): Promise<void> {
		const path = `${this.app.vault.configDir}/plugins/${this.manifest.id}/icons/reminders_icon.png`;
		try {
			const buf = await this.app.vault.adapter.readBinary(path);
			const b64 = arrayBufferToBase64(buf);
			const svg =
				`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">` +
				`<image width="24" height="24" href="data:image/png;base64,${b64}" preserveAspectRatio="xMidYMid meet"/>` +
				`</svg>`;
			addIcon(PLUGIN_APPLE_STYLE_ICON_ID, svg);
			this.appleStyleIconReady = true;
		} catch (error) {
			this.appleStyleIconReady = false;
			Logger.debug(CTX, 'Could not register Apple Reminders image for plugin icon', error);
		}
	}

	message(msg: string, disappearIn?: number) {
		if (disappearIn) {
			this.statusBar.setText(msg);
			setTimeout(() => this.statusBar.setText('🍎'), disappearIn);
		} else {
			this.statusBar.setText(msg);
		}
	}

	async onload() {
		await this.loadSettings();
		await this.registerAppleStyleIconFromPng();
		Logger.setDebugMode(this.settings.debugMode);
		PerfTracer.setEnabled(this.settings.performanceProfilingEnabled);

		this.statusBar = this.addStatusBarItem();
		this.statusBar.setText('🍎');

		this.addSettingTab(new RemindersSettingTab(this.app, this));

		RemindersDataService.setLogger((x, timeout?) => this.message(x, timeout));
		RemindersDataService.setSettings(this.settings);

		this.reminderLinkManager = new ReminderLinkManager(this);
		this.reminderLinkManager.register();

		this.cacheStore = new FileCacheStore(this.app.vault.adapter as any, this.manifest.id);
		try {
			const snapshot = await this.cacheStore.loadSnapshot();
			if (snapshot) {
				RemindersDataService.setCacheSnapshot(snapshot);
				Logger.debug(CTX, 'Cache hydrated on load', { listCount: snapshot.lists?.length ?? 0 });
			} else {
				Logger.debug(CTX, 'No cache snapshot available on load');
			}
		} catch (error) {
			Logger.debug(CTX, 'Failed to hydrate cache snapshot on load; continuing without cache.', error);
		} finally {
			RemindersDataService.setCacheHydrationDone();
		}

		this.linkRegistry = new LinkRegistry(this.app.vault.adapter as any, this.manifest.id);
		try {
			await this.linkRegistry.load();
		} catch (error) {
			Logger.debug(CTX, 'Failed to load link registry; starting empty', error);
		}

		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				if (file instanceof TFile) {
					this.linkRegistry?.updateNotePath(oldPath, file.path);
					this.reminderLinkManager?.onFileRenamed(oldPath, file.path);
				}
			}),
		);

		this.registerEvent(
			this.app.vault.on('delete', (file) => {
				if (file instanceof TFile) {
					this.linkRegistry?.removeByNotePath(file.path);
					this.reminderLinkManager?.onFileDeleted(file.path);
				}
			}),
		);

		this.app.workspace.onLayoutReady(() => {
			this.linkRegistry?.validateAndPrune(
				(path) => this.app.vault.getAbstractFileByPath(path) instanceof TFile,
			);

			this.registerEvent(
				this.app.vault.on('create', (file) => {
					if (file instanceof TFile && file.extension === 'md') {
						void this.handlePossibleDuplicateLinkedNote(file);
					}
				}),
			);
		});

		this.registerView(VIEW_TYPE_REMINDERS_APPLE, (leaf) => new RemindersAppleView(leaf, this));

		const ribbon = this.addRibbonIcon('list-checks', 'Open Apple Reminders', () => {
			this.activateViewDefault();
		});
		this.ribbonIconEl = ribbon;
		this.refreshRibbonIcon();

		this.addCommand({
			id: 'open-apple-reminders',
			name: 'Open Apple Reminders',
			callback: () => this.activateViewDefault(),
		});

		this.addCommand({
			id: 'open-apple-reminders-tab',
			name: 'Open Apple Reminders in New Tab',
			callback: () => this.activateViewInTab(),
		});

		this.addCommand({
			id: 'open-apple-reminders-window',
			name: 'Open Apple Reminders in New Window',
			callback: () => this.activateViewInWindow(),
		});

		this.addCommand({
			id: 'apple-reminders-load-now',
			name: 'Load Apple Reminders now',
			callback: () => void this.triggerLoadReminders(),
		});

		this.addCommand({
			id: 'apple-reminders-full-sync',
			name: 'Full sync — Refresh lists from Reminders',
			callback: () => void this.triggerFullSync(),
		});

		Logger.info(CTX, 'Plugin loaded', { text: '🍎' });
	}

	onunload() {
		// In-memory cleanup only. Obsidian re-initialises leaves after plugin
		// updates, so we must not call detachLeavesOfType here.
	}

	async activateView() {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE)[0];

		if (!leaf) {
			const rightLeaf = workspace.getRightLeaf(false);
			if (rightLeaf) {
				await rightLeaf.setViewState({ type: VIEW_TYPE_REMINDERS_APPLE, active: true });
				leaf = rightLeaf;
			}
		}

		if (leaf) workspace.revealLeaf(leaf);
	}

	async activateViewInTab() {
		const { workspace } = this.app;
		const leaf = workspace.getLeaf('tab');
		await leaf.setViewState({ type: VIEW_TYPE_REMINDERS_APPLE, active: true });
		workspace.revealLeaf(leaf);
	}

	async activateViewInWindow() {
		const { workspace } = this.app;
		const leaf = workspace.openPopoutLeaf({ size: { width: 800, height: 600 } });
		await leaf.setViewState({ type: VIEW_TYPE_REMINDERS_APPLE, active: true });
		workspace.revealLeaf(leaf);
	}

	async activateViewDefault() {
		switch (this.settings.defaultOpenMode) {
			case 'tab':
				return this.activateViewInTab();
			case 'window':
				return this.activateViewInWindow();
			default:
				return this.activateView();
		}
	}

	/** Trigger initial load on the Apple Reminders view. Useful when startup mode is manual. */
	async triggerLoadReminders(): Promise<void> {
		let leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE);
		let leaf = leaves[0];
		if (!leaf) {
			await this.activateViewDefault();
			leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE);
			leaf = leaves[0];
		}
		if (leaf?.view instanceof RemindersAppleView) {
			void leaf.view.beginInitialLoad();
		}
	}

	/** Run full sync (re-fetch lists, counts, reminders) on the Apple Reminders view. */
	async triggerFullSync(): Promise<void> {
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE);
		const leaf = leaves[0];
		if (!leaf?.view || !(leaf.view instanceof RemindersAppleView)) {
			await this.activateViewDefault();
			const again = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE)[0];
			if (again?.view instanceof RemindersAppleView) {
				void again.view.runFullSync();
			}
			return;
		}
		void leaf.view.runFullSync();
	}

	/** Trigger an immediate in-place refresh for any open Apple Reminders views after note-driven changes. */
	refreshOpenRemindersViewsFromLinkedNote(): void {
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE);
		for (const leaf of leaves) {
			if (leaf.view instanceof RemindersAppleView) {
				leaf.view.refreshFromExternalMutation();
			}
		}
	}

	async moveViewToPopout() {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE)[0];
		if (existing) {
			workspace.moveLeafToPopout(existing, { size: { width: 800, height: 600 } });
		} else {
			await this.activateViewInWindow();
		}
	}

	notifySettingsChanged() {
		RemindersDataService.setSettings(this.settings);
		this.reminderLinkManager?.onSettingsChanged();
		this.refreshRibbonIcon();
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_REMINDERS_APPLE);
		void Promise.all(
			leaves.map(async (leaf) => {
				await leaf.setViewState(leaf.getViewState());
				if (leaf.view instanceof RemindersAppleView) {
					leaf.view.restartAutoRefresh();
				}
			}),
		);
	}

	async persistCacheSnapshot() {
		if (!this.cacheStore) return;
		const snapshot = RemindersDataService.getCacheSnapshot();
		if (!snapshot) return;
		await this.cacheStore.saveSnapshot(snapshot);
	}

	async deleteAllData(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS };
		await this.saveSettings();

		const adapter = this.app.vault.adapter as any;
		const pluginId = this.manifest.id;
		const filesToDelete = [
			`.obsidian/plugins/${pluginId}/cache.json`,
			`.obsidian/plugins/${pluginId}/link-registry.json`,
		];

		for (const file of filesToDelete) {
			try {
				if (adapter.exists && await adapter.exists(file)) {
					await adapter.remove(file);
				}
			} catch {
				Logger.debug(CTX, `Could not delete ${file} during reset`);
			}
		}

		if (this.linkRegistry) {
			this.linkRegistry.clear();
		}

		RemindersDataService.setSettings(this.settings);
		RemindersDataService.setCacheSnapshot(null);
		this.notifySettingsChanged();
	}

	/**
	 * When a new .md file appears (e.g. user duplicated a linked note),
	 * strip any reminder IDs that are already registered to a different file
	 * so the copy doesn't interfere with the original's sync.
	 */
	private async handlePossibleDuplicateLinkedNote(file: TFile): Promise<void> {
		if (!this.linkRegistry || this.linkRegistry.size === 0) return;

		// Small delay so Obsidian finishes writing the file content.
		await new Promise<void>((resolve) => window.setTimeout(resolve, 300));

		// Re-check file still exists (could have been deleted in the interim).
		if (!this.app.vault.getAbstractFileByPath(file.path)) return;

		let content: string;
		try {
			content = await this.app.vault.cachedRead(file);
		} catch {
			return;
		}

		const refs = parseLinkedReminderRefs(content);
		if (refs.checkboxes.length === 0 && refs.cards.length === 0) return;

		const idToPath = this.linkRegistry.getReminderIdToPathMap();
		const conflicting: string[] = [];

		for (const cb of refs.checkboxes) {
			const owner = idToPath.get(cb.id);
			if (owner && owner !== file.path) conflicting.push(cb.id);
		}
		for (const card of refs.cards) {
			const owner = idToPath.get(card.id);
			if (owner && owner !== file.path) conflicting.push(card.id);
		}

		if (conflicting.length === 0) return;

		const conflictSet = new Set(conflicting);
		Logger.debug(CTX, 'Detected duplicate reminder IDs in newly created file', {
			filePath: file.path,
			conflictingIds: conflicting,
		});

		try {
			await this.app.vault.process(file, (data) => {
				return this.stripConflictingReminderBlocks(data, conflictSet);
			});
			new Notice(
				'Copied reminder links were removed to prevent conflicts with the original note.',
				5000,
			);
		} catch (error) {
			Logger.error(CTX, 'Failed to strip duplicate reminder IDs from copied note', error);
		}
	}

	private stripConflictingReminderBlocks(content: string, conflictIds: Set<string>): string {
		const lines = content.split('\n');
		const result: string[] = [];
		let i = 0;

		while (i < lines.length) {
			const line = lines[i];
			const trimmed = line.trim();

			if (trimmed === `\`\`\`${REMINDER_CODE_BLOCK_LANG}`) {
				const blockStart = i;
				const blockLines = [line];
				i++;
				let blockId: string | null = null;
				while (i < lines.length) {
					blockLines.push(lines[i]);
					if (lines[i].trim() === '```') { i++; break; }
					const idMatch = lines[i].match(/^id:\s*(.+)/);
					if (idMatch) blockId = idMatch[1].trim();
					i++;
				}
				if (blockId && conflictIds.has(blockId)) {
					Logger.debug(CTX, 'Stripped conflicting reminder card block', {
						blockId,
						startLine: blockStart,
					});
					continue;
				}
				result.push(...blockLines);
				continue;
			}

			const idCommentMatch = line.match(/<!--\s*reminder-id:\s*([^>\s]+)\s*-->/i);
			if (idCommentMatch) {
				const lineId = idCommentMatch[1];
				if (conflictIds.has(lineId)) {
					Logger.debug(CTX, 'Stripped conflicting inline reminder ref', { lineId });
					i++;
					continue;
				}
			}

			result.push(line);
			i++;
		}

		return result.join('\n');
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
