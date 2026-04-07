import { Editor, MarkdownFileInfo, MarkdownView, Notice, setIcon, TFile } from 'obsidian';
import { moment } from 'obsidian';
import type AppleRemindersPlugin from '../main';
import { RemindersDataService, type ReminderLinkState } from '../data/reminders-data.service';
import { Logger } from '../data/logger';
import { PerfTracer, type PerfStatus } from '../data/perf-tracer';
import { APPLE_DATE_FORMAT } from '../data/constants';
import { remapColor, loadListIconSvg } from '../data/list-appearance';
import type { ListModel } from '../models/shared.models';
import type { PriorityColorMode } from '../models/settings.types';
import {
	buildEmbeddedCardBlockFromSource,
	formatDueDateLabel,
	parseLinkedReminderRefs,
	REMINDER_CODE_BLOCK_LANG,
	stripReminderIdComment,
	type ReminderCardSource,
} from './reminder-markdown';
import {
	buildReminderDragPayload,
	hasReminderDragType,
	readReminderDragPayload,
	toDragReminder,
	type DragReminder,
	type ReminderDragPayload,
} from './drag-drop-payload';
import { parse } from 'yaml';
import {
	clearInsertionLine,
	clearDeniedDropCursor,
	clearFileExplorerHighlight,
	handleEditorDrop as handleEditorDropImpl,
	handleGlobalDragOver as handleGlobalDragOverImpl,
	handleGlobalDrop as handleGlobalDropImpl,
	resolveFileExplorerFolderPath,
	formatInsertMessage,
	showActionNotice as showActionNoticeImpl,
	type InsertionLineState,
	type DropPopoverState,
} from './editor-drop-handler';
import { createLinkedNote } from './note-creator';
import {
	applyRefreshToContent,
	computeChangedCheckboxes,
	getCheckboxStateMap,
	pushCheckboxChanges,
	resolveCompletedBehavior,
} from './linked-checkbox-sync';

const REMOVE_MARKER = '__AR_REMOVE__';
const CTX = 'LinkManager';

type OrphanDecision = 'keep_text' | 'remove';

export class ReminderLinkManager {
	private plugin: AppleRemindersPlugin;
	private editorSyncLock = new Set<string>();
	private checkboxStateByFile = new Map<string, Map<string, boolean>>();
	private orphanPromptShownForFile = new Set<string>();
	private editingModeHintShown = false;
	private dropPopoverState: DropPopoverState = { dropPopoverEl: null };
	private insertionLineState: InsertionLineState = { insertionLineEl: null, insertionLineHost: null };

	constructor(plugin: AppleRemindersPlugin) {
		this.plugin = plugin;
	}

	register(): void {
		Logger.debug(CTX, 'Registering reminder link manager events');
		this.plugin.registerEvent(
			this.plugin.app.workspace.on('editor-drop', (evt, editor, info) => {
				void this.handleEditorDrop(evt, editor, info);
			}),
		);

		this.plugin.registerEvent(
			this.plugin.app.workspace.on('editor-change', (editor, info) => {
				void this.handleEditorChange(editor, info);
			}),
		);

		this.plugin.registerEvent(
			this.plugin.app.workspace.on('file-open', (file) => {
				void this.handleFileOpen(file);
			}),
		);

		this.plugin.registerDomEvent(document, 'dragover', (evt) => handleGlobalDragOverImpl(evt as DragEvent, this.insertionLineState));
		this.plugin.registerDomEvent(document, 'drop', (evt) => {
			const dragEvt = evt as DragEvent;
			const folderPath = resolveFileExplorerFolderPath(dragEvt.target as HTMLElement | null);
			if (folderPath !== null && hasReminderDragType(dragEvt)) {
				dragEvt.preventDefault();
				clearFileExplorerHighlight();
				void this.handleFileExplorerDrop(dragEvt, folderPath);
				return;
			}
			handleGlobalDropImpl(dragEvt, {
				editingModeHintShown: this.editingModeHintShown,
				setEditingModeHintShown: (v) => { this.editingModeHintShown = v; },
			});
		});
		this.plugin.registerDomEvent(document, 'dragend', () => {
			clearDeniedDropCursor();
			clearInsertionLine(this.insertionLineState);
			clearFileExplorerHighlight();
		});

		this.plugin.registerMarkdownCodeBlockProcessor(REMINDER_CODE_BLOCK_LANG, (source, el, ctx) => {
			void this.renderReminderCodeBlock(source, el, (ctx as any)?.sourcePath);
		});

		window.setTimeout(() => {
			void this.refreshActiveSourceEditor(true);
		}, 0);
	}

	private allowsObsidianToReminders(): boolean {
		const dir = this.plugin.settings.reminderSyncDirection ?? 'bidirectional';
		return dir === 'bidirectional' || dir === 'obsidian_to_reminders';
	}

	private allowsRemindersToObsidian(): boolean {
		const dir = this.plugin.settings.reminderSyncDirection ?? 'bidirectional';
		return dir === 'bidirectional' || dir === 'reminders_to_obsidian';
	}

	private resolveFilePath(info: MarkdownView | MarkdownFileInfo | null | undefined): string | null {
		if (!info) return null;
		const file = (info as MarkdownView).file ?? (info as MarkdownFileInfo).file;
		return file?.path ?? null;
	}

	private async handleEditorDrop(
		evt: DragEvent,
		editor: Editor,
		info: MarkdownView | MarkdownFileInfo,
	): Promise<void> {
		const ctx = {
			defaultDropFormat: this.plugin.settings.defaultDropFormat ?? 'inline_checkbox',
			embeddedCardStyle: this.plugin.settings.embeddedCardStyle ?? 'markdown',
			insertionLine: this.insertionLineState,
			dropPopover: this.dropPopoverState,
			editingModeHintShown: this.editingModeHintShown,
			setEditingModeHintShown: (v: boolean) => { this.editingModeHintShown = v; },
			resolveDropReminders: async (payload: ReminderDragPayload) => {
				if (payload.reminders.length > 0) return payload.reminders;
				if (!payload.listName) return [];
				const reminders = await RemindersDataService.getReminders(payload.listName);
				return reminders.map((item) => toDragReminder(item, payload.listName!));
			},
		};
		await handleEditorDropImpl(evt, editor, info, ctx);
	}

	private async handleEditorChange(editor: Editor, info: MarkdownView | MarkdownFileInfo): Promise<void> {
		const path = this.resolveFilePath(info);
		if (!path || this.editorSyncLock.has(path)) return;
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'handleEditorChange',
			category: 'ui',
			meta: { filePath: path },
		});
		let status: PerfStatus = 'ok';

		try {
			const content = editor.getValue();
			const refs = await interaction.step('parseLinkedReminderRefs', 'other', async () => parseLinkedReminderRefs(content));
			interaction.addMeta({
				checkboxRefs: refs.checkboxes.length,
				cardRefs: refs.cards.length,
			});
			const nextState = getCheckboxStateMap(content);
			const previousState = this.checkboxStateByFile.get(path) ?? new Map<string, boolean>();
			this.checkboxStateByFile.set(path, nextState);

			if (!this.allowsObsidianToReminders()) {
				Logger.debug(CTX, 'Skipping Obsidian -> Reminders push due to sync direction setting', { filePath: path });
				return;
			}

			const changed = computeChangedCheckboxes(refs, previousState, nextState);
			interaction.addMeta({ changedCheckboxes: changed.length });
			if (changed.length === 0) return;

			Logger.debug(CTX, 'Detected linked checkbox changes in note', {
				filePath: path,
				changes: changed.map((item) => ({ id: item.id, checked: item.checked })),
			});

			const verifiedPushCount = await interaction.step('pushCheckboxChanges', 'data', () =>
				pushCheckboxChanges(changed, {
					allowsPush: true,
					onAfterPush: (count) => {
						if (count > 0) {
							this.plugin.refreshOpenRemindersViewsFromLinkedNote();
						}
					},
				}),
			);

			await interaction.step('refreshFromRemindersAfterPush', 'data', () => this.refreshFromReminders(editor, path, false));
			if (verifiedPushCount > 0) {
				Logger.debug(CTX, 'Triggered open Reminders view refresh after linked-note checkbox push', {
					filePath: path,
					verifiedPushCount,
				});
			}
		} catch (error) {
			status = 'error';
			Logger.error(CTX, 'handleEditorChange failed', error);
		} finally {
			interaction.end(status);
		}
	}

	private async handleFileOpen(file: TFile | null): Promise<void> {
		if (!file || file.extension !== 'md') return;
		Logger.debug(CTX, 'Handling file-open for linked reminder refresh', { filePath: file.path });
		this.orphanPromptShownForFile.delete(file.path);

		this.validateHeaderBlockPosition(file);

		const view = this.plugin.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view || view.file?.path !== file.path || view.getMode() !== 'source') return;
		const editor = view.editor;
		if (!editor) return;
		let vaultText: string;
		try {
			vaultText = await this.plugin.app.vault.cachedRead(file);
		} catch (error) {
			Logger.error(CTX, `Failed to read file for linked reminder refresh on file-open: ${file.path}`, error);
			return;
		}
		try {
			await this.refreshFromReminders(editor, file.path, true, vaultText);
		} catch (error) {
			Logger.error(CTX, `Failed linked reminder refresh on file-open for ${file.path}`, error);
		}
	}

	private validateHeaderBlockPosition(file: TFile): void {
		const entry = this.plugin.linkRegistry?.getByNotePath(file.path);
		if (!entry) return;

		const cache = this.plugin.app.metadataCache.getFileCache(file);
		const content = this.plugin.app.vault.cachedRead(file);
		void content.then((text) => {
			const frontmatterEnd = cache?.frontmatterPosition?.end?.line ?? -1;
			const expectedStart = frontmatterEnd + 1;
			const lines = text.split('\n');

			for (let i = expectedStart; i < lines.length; i++) {
				const trimmed = lines[i].trim();
				if (!trimmed) continue;
				if (trimmed === `\`\`\`${REMINDER_CODE_BLOCK_LANG}`) return;
				Logger.debug(CTX, 'Header block is not at the top of linked note', {
					filePath: file.path,
					expectedLine: expectedStart,
					foundAtLine: i,
					lineContent: trimmed.slice(0, 60),
				});
				new Notice(
					'The Reminder Header Block has moved from the top of this note. ' +
					'It should be the first content block for proper sync.',
					5000,
				);
				return;
			}
		});
	}

	private async withEditorLock(filePath: string, fn: () => Promise<void> | void): Promise<void> {
		this.editorSyncLock.add(filePath);
		try {
			await fn();
		} finally {
			this.editorSyncLock.delete(filePath);
		}
	}

	private mergeStateIntoCardSource(
		source: ReminderCardSource,
		state: ReminderLinkState | null,
	): ReminderCardSource {
		if (!state) {
			return { ...source, orphaned: true };
		}
		return {
			...source,
			id: state.id,
			title: state.name || source.title,
			listName: state.listName || source.listName,
			dueDate: state.dueDate || source.dueDate,
			priority: state.priority ?? source.priority,
			notes: state.body ?? source.notes,
			orphaned: false,
			style: source.style ?? this.plugin.settings.embeddedCardStyle ?? 'markdown',
		};
	}

	private async refreshFromReminders(
		editor: Editor,
		filePath: string,
		showOrphanPrompt: boolean,
		initialTextFromVault?: string,
	): Promise<void> {
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'refreshFromReminders',
			category: 'data',
			meta: { filePath, showOrphanPrompt, contentSource: initialTextFromVault !== undefined ? 'vault' : 'editor' },
		});
		let status: PerfStatus = 'ok';
		const original = initialTextFromVault ?? editor.getValue();
		const refs = parseLinkedReminderRefs(original);
		if (refs.checkboxes.length === 0 && refs.cards.length === 0) {
			this.checkboxStateByFile.set(filePath, new Map());
			if (initialTextFromVault !== undefined && editor.getValue() !== original) {
				await this.withEditorLock(filePath, async () => {
					editor.setValue(original);
				});
			}
			Logger.debug(CTX, 'No linked reminders found in note; skipping refresh', { filePath });
			status = 'cancelled';
			interaction.end(status);
			return;
		}

		const ids = Array.from(new Set([
			...refs.checkboxes.map((item) => item.id),
			...refs.cards.map((item) => item.id),
		]));
		interaction.addMeta({
			refIds: ids.length,
			checkboxRefs: refs.checkboxes.length,
			cardRefs: refs.cards.length,
		});

		try {
			const states = await interaction.step('getReminderStatesByIds', 'data', () =>
				RemindersDataService.getReminderStatesByIds(ids),
			);
			const shouldPull = this.allowsRemindersToObsidian();
			const behavior = resolveCompletedBehavior(
				original,
				this.plugin.settings.completedReminderBehavior ?? 'keep',
			);
			interaction.addMeta({
				remindersToObsidianEnabled: shouldPull,
				completedBehavior: behavior,
			});

			const orphanIds = new Set<string>();
			for (const checkbox of refs.checkboxes) {
				if (!(states[checkbox.id] ?? null)) orphanIds.add(checkbox.id);
			}
			for (const card of refs.cards) {
				if (!(states[card.id] ?? null)) orphanIds.add(card.id);
			}

			const next = applyRefreshToContent(original, refs, states, {
				shouldPull,
				behavior,
				mergeStateIntoCardSource: (source, state) => this.mergeStateIntoCardSource(source, state),
			});

			if (next !== original) {
				await interaction.step('writeUpdatedNote', 'ui', () =>
					this.withEditorLock(filePath, async () => {
						editor.setValue(next);
					}),
				);
			} else if (initialTextFromVault !== undefined && editor.getValue() !== original) {
				await interaction.step('syncEditorToVaultText', 'ui', () =>
					this.withEditorLock(filePath, async () => {
						editor.setValue(original);
					}),
				);
			}
			this.checkboxStateByFile.set(filePath, getCheckboxStateMap(editor.getValue()));

			interaction.addMeta({
				orphanCount: orphanIds.size,
				noteChanged: next !== original,
			});
			Logger.debug(CTX, 'Completed reminder-link refresh from Reminders', {
				filePath,
				orphanIds: Array.from(orphanIds),
				showOrphanPrompt,
			});

			if (showOrphanPrompt && orphanIds.size > 0 && !this.orphanPromptShownForFile.has(filePath)) {
				this.orphanPromptShownForFile.add(filePath);
				Logger.debug(CTX, 'Showing orphan resolution prompt', {
					filePath,
					orphanIds: Array.from(orphanIds),
				});
				this.promptOrphanDecision(editor, filePath, orphanIds);
			}
		} catch (error) {
			status = 'error';
			Logger.error(CTX, `refreshFromReminders failed for ${filePath}`, error);
			throw error;
		} finally {
			interaction.end(status);
		}
	}

	private promptOrphanDecision(editor: Editor, filePath: string, orphanIds: Set<string>): void {
		const ids = Array.from(orphanIds);
		Logger.debug(CTX, 'Prompting orphan decision', {
			filePath,
			orphanIds: ids,
		});
		showActionNoticeImpl(
			'A reminder in this note no longer exists',
			[
				{
					label: 'Keep as Text',
					onClick: () => {
						Logger.debug(CTX, 'User chose orphan decision: keep_text', { filePath, orphanIds: ids });
						void this.resolveOrphans(editor, filePath, ids, 'keep_text');
					},
				},
				{
					label: 'Remove',
					onClick: () => {
						Logger.debug(CTX, 'User chose orphan decision: remove', { filePath, orphanIds: ids });
						void this.resolveOrphans(editor, filePath, ids, 'remove');
					},
				},
			],
			8000,
		);
	}

	private async resolveOrphans(
		editor: Editor,
		filePath: string,
		orphanIds: string[],
		decision: OrphanDecision,
	): Promise<void> {
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'resolveOrphans',
			category: 'ui',
			meta: {
				filePath,
				decision,
				orphanIds,
			},
		});
		let status: PerfStatus = 'ok';
		const ids = new Set(orphanIds);
		const original = editor.getValue();
		const refs = parseLinkedReminderRefs(original);
		const lines = original.split('\n');

		for (const checkbox of refs.checkboxes) {
			if (!ids.has(checkbox.id)) continue;
			if (decision === 'remove') {
				lines[checkbox.line] = REMOVE_MARKER;
			} else {
				lines[checkbox.line] = stripReminderIdComment(lines[checkbox.line]);
			}
		}

		const cardsDescending = [...refs.cards].sort((a, b) => b.startLine - a.startLine);
		for (const card of cardsDescending) {
			if (!ids.has(card.id)) continue;
			if (decision === 'remove') {
				lines.splice(card.startLine, card.endLine - card.startLine + 1);
				continue;
			}
			const fallback = card.source.title
				? `⚠️ ${card.source.title}`
				: '⚠️ Orphaned reminder';
			lines.splice(card.startLine, card.endLine - card.startLine + 1, fallback);
		}

		const next = lines.filter((line) => line !== REMOVE_MARKER).join('\n');
		if (next === original) return;

		try {
			await interaction.step('writeResolvedOrphans', 'ui', () =>
				this.withEditorLock(filePath, async () => {
					editor.setValue(next);
				}),
			);
			this.checkboxStateByFile.set(filePath, getCheckboxStateMap(editor.getValue()));
			Logger.debug(CTX, 'Applied orphan decision to note', {
				filePath,
				decision,
				orphanCount: orphanIds.length,
			});
		} catch (error) {
			status = 'error';
			Logger.error(CTX, `resolveOrphans failed for ${filePath}`, error);
			throw error;
		} finally {
			interaction.end(status);
		}
	}

	private getActiveSourceEditorForPath(path?: string): { editor: Editor; filePath: string } | null {
		const view = this.plugin.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view || view.getMode() !== 'source' || !view.file) return null;
		if (path && view.file.path !== path) return null;
		return { editor: view.editor, filePath: view.file.path };
	}

	private async refreshActiveSourceEditor(showOrphanPrompt: boolean, path?: string): Promise<void> {
		const active = this.getActiveSourceEditorForPath(path);
		if (!active) {
			Logger.debug(CTX, 'Skipping active source refresh because no matching source editor was found', {
				path,
			});
			return;
		}
		Logger.debug(CTX, 'Refreshing active source editor linked reminders', {
			filePath: active.filePath,
			showOrphanPrompt,
		});
		await this.refreshFromReminders(active.editor, active.filePath, showOrphanPrompt);
	}

	private getCurrentPriorityColorMode(_listName?: string): PriorityColorMode {
		return this.plugin.settings.defaultPriorityColorMode ?? 'preset';
	}

	private parseReminderCardSource(source: string): ReminderCardSource | null {
		try {
			const parsed = parse(source) as ReminderCardSource | null;
			if (parsed?.id) return parsed;
		} catch {
			// fallback below
		}
		// Minimal fallback parser for simple `key: value` blocks.
		const out: ReminderCardSource = { id: '' };
		for (const line of source.split('\n')) {
			const idx = line.indexOf(':');
			if (idx <= 0) continue;
			const key = line.slice(0, idx).trim();
			const value = line.slice(idx + 1).trim();
			if (key === 'id') out.id = value;
			if (key === 'style') out.style = value === 'apple' ? 'apple' : 'markdown';
			if (key === 'title') out.title = value;
			if (key === 'listName') out.listName = value;
			if (key === 'dueDate') out.dueDate = value;
			if (key === 'notes') out.notes = value;
		}
		return out.id ? out : null;
	}

	private async renderListChip(
		container: HTMLElement,
		listName: string | undefined,
		listMeta: ListModel | null,
		listChipClass: string,
	): Promise<void> {
		if (!listName) return;
		const chip = container.createDiv({ cls: listChipClass });
		const color = remapColor(listMeta?.color);
		const iconWrap = chip.createDiv({ cls: 'ar-linked-card-list-icon' });
		iconWrap.style.backgroundColor = color;
		const iconInner = iconWrap.createDiv({ cls: 'ar-linked-card-list-icon-inner' });
		chip.createSpan({ cls: 'ar-linked-card-list-name', text: listName });
		const emblem = listMeta?.emblem;
		const app = this.plugin.app;
		const pluginId = this.plugin.manifest.id;
		const weight = this.plugin.settings.iconWeight ?? 'regular';
		try {
			const svg = await loadListIconSvg(app, pluginId, emblem, weight);
			iconInner.innerHTML = svg;
		} catch {
			// leave icon inner empty; circle color still shows
		}
	}

	private renderCardMeta(
		container: HTMLElement,
		state: ReminderLinkState | null,
		source: ReminderCardSource,
		listMeta: ListModel | null,
		style: 'obsidian' | 'apple',
	): void {
		const listName = state?.listName ?? source.listName;
		const due = formatDueDateLabel(state?.dueDate ?? source.dueDate);
		const priority = state?.priority ?? source.priority;
		const hasDue = Boolean(due);
		const hasPriority = typeof priority === 'number' && priority > 0;
		const hasList = Boolean(listName);
		if (!hasDue && !hasPriority && !hasList) return;

		const meta = container.createDiv({ cls: 'ar-linked-card-meta' });
		if (hasList) {
			void this.renderListChip(meta, listName ?? undefined, listMeta, 'ar-linked-card-list');
		}
		if (hasDue) {
			if (style === 'apple') {
				const rawDue = state?.dueDate ?? source.dueDate;
				const dueEl = meta.createDiv({ cls: 'ar-reminder-due' });
				const dueIcon = dueEl.createSpan({ cls: 'ar-reminder-due-icon' });
				setIcon(dueIcon, 'clock');
				const parsed = rawDue ? moment(rawDue, APPLE_DATE_FORMAT) : null;
				const formatted = parsed?.isValid() ? parsed.format('MMM D, YYYY · h:mm a') : due ?? rawDue ?? '';
				dueEl.createSpan({ text: formatted });
			} else {
				meta.createSpan({ text: `📅 ${due}` });
			}
		}
		if (hasPriority && style === 'obsidian') {
			const prio = priority! <= 1 ? '🔴 High priority' : priority! <= 5 ? '🟠 Medium priority' : '🔵 Low priority';
			meta.createSpan({ text: prio });
		}
	}

	private async renderReminderCodeBlock(source: string, el: HTMLElement, sourcePath?: string): Promise<void> {
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'renderReminderCodeBlock',
			category: 'ui',
			meta: { sourcePath: sourcePath ?? null },
		});
		let status: PerfStatus = 'ok';
		el.empty();
		const parsed = this.parseReminderCardSource(source);
		if (!parsed?.id) {
			el.createSpan({ text: 'Invalid apple-reminder block: missing id.' });
			Logger.debug(CTX, 'Skipped rendering invalid apple-reminder block (missing id)');
			return;
		}
		interaction.addMeta({ reminderId: parsed.id, style: parsed.style });

		try {
			const stateMap = await interaction.step('getReminderStatesByIds', 'data', () =>
				RemindersDataService.getReminderStatesByIds([parsed.id]),
			);
			const state = stateMap[parsed.id] ?? null;
			const style = parsed.style ?? this.plugin.settings.embeddedCardStyle ?? 'markdown';
			const listName = state?.listName ?? parsed.listName;
			let listMeta: ListModel | null = null;
			try {
				listMeta = await RemindersDataService.getListMetaByName(listName);
			} catch {
				// use listMeta null; list chip will show name only
			}
			const orphaned = !state;
			const pushAllowed = this.allowsObsidianToReminders();
			interaction.addMeta({
				orphaned,
				pushAllowed,
				resolvedStyle: style,
			});

			const wrapper = el.createDiv({ cls: `ar-linked-reminder-card ar-linked-reminder-card-${style}` });
			if (orphaned) wrapper.addClass('is-orphaned');
			if (parsed.displayMode === 'banner') {
				wrapper.addClass('ar-header-block');
				const accentColor = listMeta?.color ? remapColor(listMeta.color) : null;
				if (accentColor) {
					wrapper.style.setProperty('--ar-banner-accent', accentColor);
				}
			}

			if (style === 'apple') {
				this.renderAppleCard(wrapper, state, parsed, listMeta, orphaned, pushAllowed, source, el, sourcePath);
			} else {
				this.renderObsidianCard(wrapper, state, parsed, listMeta, orphaned, pushAllowed, source, el, sourcePath);
			}

			Logger.debug(CTX, 'Rendered reminder card block', {
				reminderId: parsed.id,
				orphaned,
				pushAllowed,
				displayMode: parsed.displayMode ?? 'card',
				sourcePath: sourcePath ?? null,
			});
		} catch (error) {
			status = 'error';
			Logger.error(CTX, `renderReminderCodeBlock failed for reminder ${parsed.id}`, error);
			el.empty();
			el.createSpan({ text: `Failed to render reminder block: ${(error as Error)?.message ?? 'Unknown error'}` });
		} finally {
			interaction.end(status);
		}
	}

	private createPriorityBadge(
		parent: HTMLElement,
		priority: number,
		listMeta: ListModel | null,
		badgeClassPrefix: string,
	): void {
		if (!(priority > 0)) return;
		const count = Math.ceil((10 - priority) / 3);
		const baseClass =
			priority <= 1 ? `${badgeClassPrefix}-high` : priority <= 5 ? `${badgeClassPrefix}-medium` : `${badgeClassPrefix}-low`;
		const mode = this.getCurrentPriorityColorMode(listMeta?.name);
		const badgeEl = parent.createSpan({
			cls: `ar-priority-badge ${baseClass}${mode === 'accent' ? ' ar-prio-accent-mode' : ''}`,
			text: '!'.repeat(count),
		});
		if (mode === 'accent' && listMeta?.color) {
			badgeEl.style.color = remapColor(listMeta.color);
		}
	}

	private renderObsidianCard(
		wrapper: HTMLElement,
		state: ReminderLinkState | null,
		parsed: ReminderCardSource,
		listMeta: ListModel | null,
		orphaned: boolean,
		pushAllowed: boolean,
		source: string,
		el: HTMLElement,
		sourcePath: string | undefined,
	): void {
		const header = wrapper.createDiv({ cls: 'ar-linked-card-header' });

		// Use the same centered circle-checkbox UI as the rest of the plugin.
		// This avoids misaligned unicode glyphs and keeps the toggle consistent.
		const checkbox = header.createDiv({ cls: 'ar-circle-checkbox' });
		let completed = Boolean(state?.completed);
		if (completed) checkbox.addClass('is-checked');

		const disabled = orphaned || !pushAllowed;
		if (disabled) {
			checkbox.addClass('is-disabled');
			if (!pushAllowed) checkbox.title = 'Sync direction currently blocks Obsidian → Reminders updates.';
		}

		const priority = state?.priority ?? parsed.priority;
		this.createPriorityBadge(header, typeof priority === 'number' ? priority : 0, listMeta, 'ar-linked-prio');
		const titleText = state?.name || parsed.title || 'Reminder';
		header.createSpan({ cls: 'ar-linked-card-title', text: orphaned ? `⚠️ ${titleText}` : titleText });
		const refreshButton = header.createEl('button', { cls: 'ar-linked-card-refresh', text: 'Refresh' });

		this.renderCardMeta(wrapper, state, parsed, listMeta, 'obsidian');
		const notes = state?.body ?? parsed.notes;
		if (notes) {
			wrapper.createDiv({ cls: 'ar-linked-card-notes', text: notes });
		}
		if (orphaned) {
			wrapper.createDiv({ cls: 'ar-linked-card-warning', text: 'This reminder no longer exists in Apple Reminders.' });
		}

		checkbox.addEventListener('click', () => {
			if (!state || disabled) return;
			void (async () => {
				const prevCompleted = completed;
				const nextCompleted = !prevCompleted;
				const originalPointerEvents = checkbox.style.pointerEvents;

				// Optimistic UI: completion state doesn't require rewriting the note,
				// so we avoid a full editor refresh to prevent flicker.
				checkbox.toggleClass('is-checked', nextCompleted);
				checkbox.style.pointerEvents = 'none';

				Logger.debug(CTX, 'Card toggle clicked', {
					reminderId: parsed.id,
					newCompletedState: nextCompleted,
					sourcePath: sourcePath ?? null,
				});
				try {
					const updated = await RemindersDataService.setReminderCompletedById(parsed.id, nextCompleted);
					// Embedded cards (as opposed to inline checkboxes) don't always trigger the
					// editor-change checkbox diff path, so explicitly refresh the sidebar.
					this.plugin.refreshOpenRemindersViewsFromLinkedNote();

					if (updated) {
						completed = nextCompleted;
					}
					// If we couldn't verify the reminder or it's now orphaned, re-render so the
					// warning/disabled state is correct.
					if (!updated) {
						checkbox.toggleClass('is-checked', prevCompleted);
						await this.renderReminderCodeBlock(source, el, sourcePath);
					}
				} catch (error) {
					checkbox.toggleClass('is-checked', prevCompleted);
					Logger.error(CTX, `Failed card toggle for reminder ${parsed.id}`, error);
				} finally {
					checkbox.style.pointerEvents = originalPointerEvents;
				}
			})();
		});
		refreshButton.addEventListener('click', () => {
			void (async () => {
				Logger.debug(CTX, 'Card refresh clicked', {
					reminderId: parsed.id,
					sourcePath: sourcePath ?? null,
				});
				try {
					await this.refreshActiveSourceEditor(true, sourcePath);
					await this.renderReminderCodeBlock(source, el, sourcePath);
				} catch (error) {
					Logger.error(CTX, `Failed card refresh for reminder ${parsed.id}`, error);
				}
			})();
		});
	}

	private renderAppleCard(
		wrapper: HTMLElement,
		state: ReminderLinkState | null,
		parsed: ReminderCardSource,
		listMeta: ListModel | null,
		orphaned: boolean,
		pushAllowed: boolean,
		source: string,
		el: HTMLElement,
		sourcePath: string | undefined,
	): void {
		const header = wrapper.createDiv({ cls: 'ar-linked-card-header ar-linked-card-header-apple' });
		const checkbox = header.createDiv({ cls: 'ar-circle-checkbox' });

		let completed = Boolean(state?.completed);
		if (completed) checkbox.addClass('is-checked');
		if (orphaned || !pushAllowed) checkbox.addClass('is-disabled');
		checkbox.addEventListener('click', () => {
			if (!state || !pushAllowed || orphaned) return;
			void (async () => {
				const prevCompleted = completed;
				const nextCompleted = !prevCompleted;
				const originalPointerEvents = checkbox.style.pointerEvents;
				// Optimistic UI: completion state doesn't require rewriting the note.
				checkbox.toggleClass('is-checked', nextCompleted);
				checkbox.style.pointerEvents = 'none';

				try {
					const updated = await RemindersDataService.setReminderCompletedById(parsed.id, nextCompleted);
					// Embedded cards (as opposed to inline checkboxes) don't always trigger the
					// editor-change checkbox diff path, so explicitly refresh the sidebar.
					this.plugin.refreshOpenRemindersViewsFromLinkedNote();

					if (updated) {
						completed = nextCompleted;
					}
					// If we couldn't verify the reminder or it's now orphaned, re-render so the
					// warning/disabled state is correct.
					if (!updated) {
						checkbox.toggleClass('is-checked', prevCompleted);
						await this.renderReminderCodeBlock(source, el, sourcePath);
					}
				} catch (error) {
					checkbox.toggleClass('is-checked', prevCompleted);
					Logger.error(CTX, `Failed card toggle for reminder ${parsed.id}`, error);
				} finally {
					checkbox.style.pointerEvents = originalPointerEvents;
				}
			})();
		});
		const priority = state?.priority ?? parsed.priority;
		this.createPriorityBadge(header, typeof priority === 'number' ? priority : 0, listMeta, 'ar-prio');
		const titleText = state?.name || parsed.title || 'Reminder';
		header.createSpan({ cls: 'ar-linked-card-title ar-reminder-name', text: orphaned ? `⚠️ ${titleText}` : titleText });
		const refreshBtn = header.createEl('button', { cls: 'ar-linked-card-refresh' });
		setIcon(refreshBtn, 'refresh-cw');
		refreshBtn.addEventListener('click', () => {
			void (async () => {
				try {
					await this.refreshActiveSourceEditor(true, sourcePath);
					await this.renderReminderCodeBlock(source, el, sourcePath);
				} catch (error) {
					Logger.error(CTX, `Failed card refresh for reminder ${parsed.id}`, error);
				}
			})();
		});

		this.renderCardMeta(wrapper, state, parsed, listMeta, 'apple');
		const notes = state?.body ?? parsed.notes;
		if (notes) {
			wrapper.createDiv({ cls: 'ar-linked-card-notes ar-reminder-notes', text: notes });
		}
		if (orphaned) {
			wrapper.createDiv({ cls: 'ar-linked-card-warning', text: 'This reminder no longer exists in Apple Reminders.' });
		}
	}

	onSettingsChanged(): void {
		Logger.debug(CTX, 'Settings changed; refreshing active source editor links');
		void this.refreshActiveSourceEditor(false);
	}

	onFileRenamed(oldPath: string, newPath: string): void {
		if (this.checkboxStateByFile.has(oldPath)) {
			this.checkboxStateByFile.set(newPath, this.checkboxStateByFile.get(oldPath)!);
			this.checkboxStateByFile.delete(oldPath);
		}
		if (this.orphanPromptShownForFile.has(oldPath)) {
			this.orphanPromptShownForFile.delete(oldPath);
			this.orphanPromptShownForFile.add(newPath);
		}
		if (this.editorSyncLock.has(oldPath)) {
			this.editorSyncLock.delete(oldPath);
			this.editorSyncLock.add(newPath);
		}
	}

	onFileDeleted(path: string): void {
		this.checkboxStateByFile.delete(path);
		this.orphanPromptShownForFile.delete(path);
		this.editorSyncLock.delete(path);
	}

	private async handleFileExplorerDrop(evt: DragEvent, folderPath: string): Promise<void> {
		const payload = readReminderDragPayload(evt);
		if (!payload || payload.reminders.length === 0) {
			Logger.debug(CTX, 'File explorer drop: no reminders in payload');
			return;
		}

		Logger.debug(CTX, 'File explorer drop detected', {
			folderPath,
			reminderCount: payload.reminders.length,
		});

		for (const reminder of payload.reminders) {
			await createLinkedNote(this.plugin, reminder, { targetFolder: folderPath });
		}
	}

	prepareExternalListDragPayload(listName: string, reminders: DragReminder[]) {
		return buildReminderDragPayload(reminders, { listName, source: 'list-row' });
	}
}
