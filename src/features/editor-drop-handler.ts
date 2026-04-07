import { Editor, MarkdownFileInfo, MarkdownView, Notice } from 'obsidian';
import { RemindersDataService } from '../data/reminders-data.service';
import { Logger } from '../data/logger';
import { PerfTracer, type PerfStatus } from '../data/perf-tracer';
import {
	buildReminderInsertText,
	isLineInMarkdownTable,
	isLineInsideFencedCode,
	type InsertDropFormat,
} from './reminder-markdown';
import {
	hasReminderDragType,
	readReminderDragPayload,
	type DragReminder,
	type ReminderDragPayload,
} from './drag-drop-payload';

const CTX = 'EditorDrop';
const READING_MODE_HINT = 'Drag & Drop is only available in Editing Mode.';
const INVALID_INSERT_HINT = 'Reminder cannot be inserted here.';

export interface InsertionLineState {
	insertionLineEl: HTMLElement | null;
	insertionLineHost: HTMLElement | null;
}

export interface DropPopoverState {
	dropPopoverEl: HTMLElement | null;
}

export interface EditorDropContext {
	defaultDropFormat: string;
	embeddedCardStyle: string;
	insertionLine: InsertionLineState;
	dropPopover: DropPopoverState;
	editingModeHintShown: boolean;
	setEditingModeHintShown: (v: boolean) => void;
	resolveDropReminders: (payload: ReminderDragPayload) => Promise<DragReminder[]>;
}

export interface ActionNoticeButton {
	label: string;
	onClick: () => void;
}

export function clearInsertionLine(state: InsertionLineState): void {
	if (state.insertionLineEl) {
		state.insertionLineEl.remove();
	}
	state.insertionLineEl = null;
	state.insertionLineHost = null;
}

export function clearDeniedDropCursor(): void {
	document.body.classList.remove('ar-reminder-drop-not-allowed');
}

export function updateInsertionLine(evt: DragEvent, target: HTMLElement | null, state: InsertionLineState): void {
	const editorHost = target?.closest('.cm-editor') as HTMLElement | null;
	if (!editorHost) {
		clearInsertionLine(state);
		return;
	}
	const lineEl = target?.closest('.cm-line') as HTMLElement | null;
	if (!lineEl) {
		clearInsertionLine(state);
		return;
	}
	if (!state.insertionLineEl || state.insertionLineHost !== editorHost) {
		clearInsertionLine(state);
		const line = document.createElement('div');
		line.className = 'ar-drop-insertion-line';
		state.insertionLineEl = line;
		state.insertionLineHost = editorHost;
		editorHost.appendChild(line);
	}
	const hostRect = editorHost.getBoundingClientRect();
	const lineRect = lineEl.getBoundingClientRect();
	const top = Math.max(0, lineRect.top - hostRect.top);
	state.insertionLineEl!.style.top = `${top}px`;
	state.insertionLineEl!.style.left = '8px';
	state.insertionLineEl!.style.right = '8px';
}

export function resolveFileExplorerFolderPath(target: HTMLElement | null): string | null {
	if (!target) return null;
	const explorer = target.closest('.workspace-leaf-content[data-type="file-explorer"]');
	if (!explorer) return null;

	const folderTitle = target.closest('.nav-folder-title') as HTMLElement | null;
	if (folderTitle) {
		return folderTitle.dataset.path ?? null;
	}

	const navFolder = target.closest('.nav-folder') as HTMLElement | null;
	if (navFolder) {
		const title = navFolder.querySelector('.nav-folder-title') as HTMLElement | null;
		return title?.dataset.path ?? null;
	}
	return null;
}

export function handleGlobalDragOver(evt: DragEvent, state: InsertionLineState): void {
	if (!hasReminderDragType(evt)) {
		clearDeniedDropCursor();
		clearInsertionLine(state);
		clearFileExplorerHighlight();
		return;
	}
	const target = evt.target as HTMLElement | null;
	const isPreview = Boolean(target?.closest('.markdown-preview-view'));
	document.body.classList.toggle('ar-reminder-drop-not-allowed', isPreview);
	if (isPreview && evt.dataTransfer) {
		evt.dataTransfer.dropEffect = 'none';
	}

	const folderPath = resolveFileExplorerFolderPath(target);
	if (folderPath !== null) {
		clearInsertionLine(state);
		if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'copy';
		highlightFileExplorerFolder(target);
		return;
	}
	clearFileExplorerHighlight();

	if (!isPreview) {
		updateInsertionLine(evt, target, state);
	} else {
		clearInsertionLine(state);
	}
}

let highlightedFolderEl: HTMLElement | null = null;

function highlightFileExplorerFolder(target: HTMLElement | null): void {
	const folderTitle = target?.closest('.nav-folder-title') as HTMLElement | null;
	if (folderTitle === highlightedFolderEl) return;
	clearFileExplorerHighlight();
	if (folderTitle) {
		folderTitle.classList.add('ar-folder-drop-highlight');
		highlightedFolderEl = folderTitle;
	}
}

export function clearFileExplorerHighlight(): void {
	if (highlightedFolderEl) {
		highlightedFolderEl.classList.remove('ar-folder-drop-highlight');
		highlightedFolderEl = null;
	}
}

export function handleGlobalDrop(evt: DragEvent, ctx: { editingModeHintShown: boolean; setEditingModeHintShown: (v: boolean) => void }): void {
	clearDeniedDropCursor();
	if (!hasReminderDragType(evt)) return;
	const target = evt.target as HTMLElement | null;
	const isPreview = Boolean(target?.closest('.markdown-preview-view'));
	if (!isPreview) return;
	evt.preventDefault();
	if (!ctx.editingModeHintShown) {
		new Notice(READING_MODE_HINT, 3000);
		ctx.setEditingModeHintShown(true);
		Logger.debug(CTX, 'Blocked reminder drop in reading mode and showed one-time hint');
	}
}

export function resolveDropPos(evt: DragEvent, editor: Editor): { line: number; ch: number } {
	const cm = (editor as any).cm;
	if (cm && typeof cm.posAtCoords === 'function') {
		try {
			const offset = cm.posAtCoords({ x: evt.clientX, y: evt.clientY });
			if (typeof offset === 'number' && offset >= 0 && typeof editor.offsetToPos === 'function') {
				return editor.offsetToPos(offset);
			}
		} catch {
			// Fall through to editor cursor.
		}
	}
	return editor.getCursor();
}

export function isInvalidDropTarget(editor: Editor, line: number): boolean {
	const lines = editor.getValue().split('\n');
	if (line < 0 || line >= lines.length) return false;
	if (isLineInsideFencedCode(lines, line)) return true;
	return isLineInMarkdownTable(lines[line]);
}

export function insertAtOffset(
	editor: Editor,
	offset: number,
	reminders: DragReminder[],
	format: InsertDropFormat,
	style: 'markdown' | 'apple',
): void {
	const text = buildReminderInsertText(reminders, format, style);
	const bounded = Math.max(0, Math.min(offset, editor.getValue().length));
	const pos = editor.offsetToPos(bounded);
	const lineText = editor.getLine(pos.line) ?? '';
	const needsLeadingBreak = pos.ch > 0;
	const needsTrailingBreak = pos.ch < lineText.length;
	const insertion = `${needsLeadingBreak ? '\n' : ''}${text}${needsTrailingBreak ? '\n' : ''}`;
	editor.replaceRange(insertion, pos);
	Logger.debug(CTX, 'Inserted reminder content into editor', {
		format,
		reminderCount: reminders.length,
		line: pos.line,
		ch: pos.ch,
	});
}

export function showActionNotice(message: string, buttons: ActionNoticeButton[], timeout = 8000): void {
	const notice = new Notice('', timeout);
	const noticeEl = (notice as any).noticeEl as HTMLElement | undefined;
	if (!noticeEl) {
		new Notice(message, timeout);
		return;
	}
	noticeEl.empty();
	const text = document.createElement('span');
	text.className = 'ar-action-notice-text';
	text.textContent = message;
	noticeEl.appendChild(text);
	for (const buttonDef of buttons) {
		const button = document.createElement('button');
		button.className = 'ar-action-notice-btn';
		button.textContent = buttonDef.label;
		button.addEventListener('click', () => buttonDef.onClick());
		noticeEl.appendChild(button);
	}
}

export function removeDropPopover(state: DropPopoverState): void {
	if (!state.dropPopoverEl) return;
	state.dropPopoverEl.remove();
	state.dropPopoverEl = null;
	Logger.debug(CTX, 'Closed drop format popover');
}

export function showDropFormatPopover(
	evt: DragEvent,
	state: DropPopoverState,
	onSelect: (format: InsertDropFormat) => void,
): void {
	removeDropPopover(state);
	const popover = document.createElement('div');
	popover.className = 'ar-drop-format-popover';
	popover.style.left = `${evt.clientX + 8}px`;
	popover.style.top = `${evt.clientY + 8}px`;
	const addButton = (label: string, format: InsertDropFormat) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = label;
		button.addEventListener('click', () => {
			onSelect(format);
			removeDropPopover(state);
		});
		popover.appendChild(button);
	};
	addButton('Checkbox', 'inline_checkbox');
	addButton('Card', 'embedded_card');
	addButton('Plain Text', 'plain_text');
	document.body.appendChild(popover);
	state.dropPopoverEl = popover;
	const outsideClick = (event: PointerEvent) => {
		const target = event.target as Node | null;
		if (!target || popover.contains(target)) return;
		removeDropPopover(state);
		document.removeEventListener('pointerdown', outsideClick, true);
	};
	window.setTimeout(() => document.addEventListener('pointerdown', outsideClick, true), 0);
	Logger.debug(CTX, 'Opened drop format popover');
}

export function formatInsertMessage(format: InsertDropFormat): string {
	if (format === 'plain_text') return 'Inserted as plain text';
	if (format === 'embedded_card') return 'Inserted as reminder card';
	return 'Inserted as synced checkbox';
}

export async function handleEditorDrop(
	evt: DragEvent,
	editor: Editor,
	info: MarkdownView | MarkdownFileInfo,
	ctx: EditorDropContext,
): Promise<void> {
	const interaction = PerfTracer.startInteraction({
		context: CTX,
		name: 'handleEditorDrop',
		category: 'ui',
	});
	let status: PerfStatus = 'ok';
	try {
		if (evt.defaultPrevented) {
			status = 'cancelled';
			return;
		}
		const payload = readReminderDragPayload(evt);
		if (!payload) {
			status = 'cancelled';
			return;
		}
		interaction.addMeta({
			source: payload.source,
			listName: payload.listName,
			payloadReminderCount: payload.reminders.length,
			altKey: evt.altKey,
		});
		const view = info instanceof MarkdownView ? info : null;
		if (view && view.getMode() !== 'source') {
			evt.preventDefault();
			if (!ctx.editingModeHintShown) {
				new Notice(READING_MODE_HINT, 3000);
				ctx.setEditingModeHintShown(true);
			}
			Logger.debug(CTX, 'Rejected reminder drop because editor is not in source mode');
			status = 'cancelled';
			return;
		}
		evt.preventDefault();
		const reminders = await interaction.step('resolveDropReminders', 'data', () => ctx.resolveDropReminders(payload));
		interaction.addMeta({ resolvedReminderCount: reminders.length });
		if (reminders.length === 0) {
			new Notice('No reminders available to insert.', 3000);
			Logger.debug(CTX, 'Drop payload resolved to empty reminder set');
			status = 'cancelled';
			return;
		}
		const dropPos = resolveDropPos(evt, editor);
		editor.setCursor(dropPos);
		interaction.addMeta({ dropLine: dropPos.line, dropCh: dropPos.ch });
		if (isInvalidDropTarget(editor, dropPos.line)) {
			new Notice(INVALID_INSERT_HINT, 2500);
			Logger.debug(CTX, 'Rejected drop due to invalid insertion target', { line: dropPos.line });
			status = 'cancelled';
			return;
		}
		const dropOffset = editor.posToOffset(dropPos);
		const style = (ctx.embeddedCardStyle === 'apple' ? 'apple' : 'markdown') as 'markdown' | 'apple';
		if (evt.altKey) {
			await interaction.step('insertPlainTextViaAlt', 'ui', async () => {
				insertAtOffset(editor, dropOffset, reminders, 'plain_text', style);
			});
			Logger.debug(CTX, 'Inserted reminders as plain text via Option modifier');
			return;
		}
		const configured = ctx.defaultDropFormat;
		interaction.addMeta({ configuredDropFormat: configured });
		if (configured === 'always_ask') {
			showDropFormatPopover(evt, ctx.dropPopover, (format) => {
				insertAtOffset(editor, dropOffset, reminders, format, style);
			});
			Logger.debug(CTX, 'Showing format popover because default format is always_ask');
			status = 'cancelled';
			return;
		}
		if (configured !== 'inline_checkbox' && configured !== 'embedded_card' && configured !== 'plain_text') {
			showActionNotice(
				'No default format set — change in Settings',
				[
					{ label: 'Checkbox', onClick: () => insertAtOffset(editor, dropOffset, reminders, 'inline_checkbox', style) },
					{ label: 'Card', onClick: () => insertAtOffset(editor, dropOffset, reminders, 'embedded_card', style) },
					{ label: 'Plain Text', onClick: () => insertAtOffset(editor, dropOffset, reminders, 'plain_text', style) },
				],
				8000,
			);
			Logger.debug(CTX, 'Prompted user for format because no valid default is configured');
			status = 'cancelled';
			return;
		}
		await interaction.step('insertConfiguredFormat', 'ui', async () => {
			insertAtOffset(editor, dropOffset, reminders, configured as InsertDropFormat, style);
		});
		const message = formatInsertMessage(configured as InsertDropFormat);
		showActionNotice(message, [
			{
				label: 'Insert as Plain Text',
				onClick: () => {
					editor.undo();
					insertAtOffset(editor, dropOffset, reminders, 'plain_text', style);
				},
			},
			{ label: 'Undo', onClick: () => editor.undo() },
		], 8000);
		Logger.debug(CTX, 'Inserted reminders via configured default drop format', {
			format: configured,
			reminderCount: reminders.length,
		});
	} catch (error) {
		status = 'error';
		Logger.error(CTX, 'handleEditorDrop failed', error);
	} finally {
		interaction.end(status);
	}
}
