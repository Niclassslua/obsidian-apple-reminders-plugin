import { Menu, moment, setIcon, setTooltip } from 'obsidian';
import type { ListModel, ReminderModel } from '../models/shared.models';
import { APPLE_DATE_FORMAT } from '../data/constants';
import { remapColor } from '../data/list-appearance';
import type { PriorityColorMode } from '../models/settings.types';
import { DRAG_HINT_TOOLTIP } from './view-constants';

export interface ReminderListContext {
	selectedReminderIdSet: Set<string>;
	currentListMeta: ListModel | null;
	getCurrentPriorityColorMode: () => PriorityColorMode;
	onReminderRowClick: (evt: MouseEvent, reminder: ReminderModel) => void;
	onReminderRowDragStart: (evt: DragEvent, reminder: ReminderModel) => void;
	onToggleReminder: (reminder: ReminderModel, row: HTMLElement, checkbox: HTMLElement) => Promise<void>;
	clearReminderSelection: () => void;
	getLinkedReminderIds: () => Set<string>;
	onCreateLinkedNote: (reminder: ReminderModel) => void;
	onOpenLinkedNote: (reminder: ReminderModel) => void;
}

export function reminderChanged(a: ReminderModel, b: ReminderModel): boolean {
	return (
		a.name !== b.name ||
		a.completed !== b.completed ||
		a.body !== b.body ||
		a['due date'] !== b['due date'] ||
		a.priority !== b.priority ||
		a.flagged !== b.flagged
	);
}

function createRowDiv(cls: string): HTMLDivElement {
	const row = document.createElement('div');
	row.className = cls;
	return row;
}

export function createReminderRowElement(
	reminder: ReminderModel,
	ctx: ReminderListContext,
): HTMLElement {
	const cls = `ar-apple-reminder-row${reminder.completed ? ' is-completed' : ''}${ctx.selectedReminderIdSet.has(reminder.id) ? ' is-selected' : ''}`;
	const row = createRowDiv(cls);
	row.draggable = true;
	row.dataset.reminderId = reminder.id;
	setTooltip(row, DRAG_HINT_TOOLTIP);
	row.addEventListener('click', (evt: MouseEvent) => ctx.onReminderRowClick(evt, reminder));
	row.addEventListener('dragstart', (evt: DragEvent) => ctx.onReminderRowDragStart(evt, reminder));
	row.addEventListener('contextmenu', (evt: MouseEvent) => {
		evt.preventDefault();
		const menu = new Menu();
		const hasLink = ctx.getLinkedReminderIds().has(reminder.id);
		if (hasLink) {
			menu.addItem((item) =>
				item.setTitle('Open linked note').setIcon('file-text').onClick(() => ctx.onOpenLinkedNote(reminder)),
			);
		} else {
			menu.addItem((item) =>
				item.setTitle('Create linked note').setIcon('file-plus').onClick(() => ctx.onCreateLinkedNote(reminder)),
			);
		}
		menu.showAtMouseEvent(evt);
	});
	buildReminderRowContent(row, reminder, ctx);
	return row;
}

export function buildReminderRowContent(row: HTMLElement, reminder: ReminderModel, ctx: ReminderListContext): void {
	const checkbox = row.createDiv({ cls: 'ar-circle-checkbox' });
	if (reminder.completed) checkbox.addClass('is-checked');
	checkbox.addEventListener('click', () => void ctx.onToggleReminder(reminder, row, checkbox));

	const info = row.createDiv({ cls: 'ar-reminder-info' });
	const nameRow = info.createDiv({ cls: 'ar-reminder-name-row' });

	if (reminder.priority && reminder.priority > 0) {
		const count = Math.ceil((10 - reminder.priority) / 3);
		const baseClass =
			reminder.priority <= 1 ? 'ar-prio-high' : reminder.priority <= 5 ? 'ar-prio-medium' : 'ar-prio-low';
		const mode = ctx.getCurrentPriorityColorMode();
		const badgeEl = nameRow.createSpan({
			cls: `ar-priority-badge ${baseClass}${mode === 'accent' ? ' ar-prio-accent-mode' : ''}`,
			text: '!'.repeat(count),
		});
		if (mode === 'accent' && ctx.currentListMeta?.color) {
			badgeEl.style.color = remapColor(ctx.currentListMeta.color);
		}
	}

	nameRow.createSpan({ cls: 'ar-reminder-name', text: reminder.name });

	if (reminder.body && reminder.body !== 'missing value') {
		info.createDiv({ cls: 'ar-reminder-notes', text: reminder.body });
	}

	if (reminder['due date'] && reminder['due date'] !== 'missing value') {
		const formatted = moment(reminder['due date'], APPLE_DATE_FORMAT).format('MMM D, YYYY · h:mm a');
		const dueEl = info.createDiv({ cls: 'ar-reminder-due' });
		const dueIcon = dueEl.createSpan({ cls: 'ar-reminder-due-icon' });
		setIcon(dueIcon, 'clock');
		dueEl.createSpan({ text: formatted });
	}

	const hasLink = ctx.getLinkedReminderIds().has(reminder.id);
	if (hasLink) {
		const linkIcon = row.createDiv({ cls: 'ar-linked-note-icon' });
		setIcon(linkIcon, 'file-text');
		linkIcon.addEventListener('click', (evt) => {
			evt.stopPropagation();
			ctx.onOpenLinkedNote(reminder);
		});
	} else {
		const createIcon = row.createDiv({ cls: 'ar-create-note-icon' });
		setIcon(createIcon, 'file-plus');
		createIcon.addEventListener('click', (evt) => {
			evt.stopPropagation();
			ctx.onCreateLinkedNote(reminder);
		});
	}
}

export function rebuildReminderRowContent(row: HTMLElement, reminder: ReminderModel, ctx: ReminderListContext): void {
	row.empty();
	row.className = `ar-apple-reminder-row${reminder.completed ? ' is-completed' : ''}${ctx.selectedReminderIdSet.has(reminder.id) ? ' is-selected' : ''}`;
	buildReminderRowContent(row, reminder, ctx);
}

export function renderReminders(
	containerEl: HTMLElement,
	rowMap: Map<string, HTMLElement>,
	reminders: ReminderModel[],
	ctx: ReminderListContext,
	createRow: (reminder: ReminderModel) => HTMLElement,
	clearSelection: () => void,
): void {
	containerEl.empty();
	rowMap.clear();
	clearSelection();

	if (reminders.length === 0) {
		const emptyEl = containerEl.createDiv({ cls: 'ar-apple-empty' });
		const emptyIcon = emptyEl.createSpan();
		setIcon(emptyIcon, 'circle-check');
		emptyEl.createEl('p', { text: 'No reminders' });
		return;
	}

	for (const reminder of reminders) {
		const row = createRow(reminder);
		containerEl.appendChild(row);
		rowMap.set(reminder.id, row);
	}
}

export function diffReminders(
	containerEl: HTMLElement,
	rowMap: Map<string, HTMLElement>,
	oldReminders: ReminderModel[],
	newReminders: ReminderModel[],
	createRow: (reminder: ReminderModel) => HTMLElement,
	reminderChangedFn: (a: ReminderModel, b: ReminderModel) => boolean,
	rebuildRowContent: (row: HTMLElement, reminder: ReminderModel) => void,
	setReminders: (r: ReminderModel[]) => void,
	onFullRender: (reminders: ReminderModel[]) => void,
): void {
	if (rowMap.size === 0 && oldReminders.length === 0) {
		setReminders(newReminders);
		onFullRender(newReminders);
		return;
	}

	const scrollTop = containerEl.scrollTop;
	const newIds = new Set(newReminders.map((r) => r.id));
	const oldById = new Map(oldReminders.map((r) => [r.id, r]));

	const emptyPlaceholder = containerEl.querySelector('.ar-apple-empty');
	if (emptyPlaceholder && newReminders.length > 0) {
		emptyPlaceholder.remove();
	}

	for (const [id, el] of Array.from(rowMap.entries())) {
		if (!newIds.has(id)) {
			el.addClass('ar-row-removing');
			rowMap.delete(id);
			setTimeout(() => el.remove(), 400);
		}
	}

	let prevEl: Element | null = null;
	for (const reminder of newReminders) {
		const existing = rowMap.get(reminder.id);

		if (existing) {
			const old = oldById.get(reminder.id);
			if (old && reminderChangedFn(old, reminder)) {
				rebuildRowContent(existing, reminder);
			}
			const actualPrev = existing.previousElementSibling;
			if (actualPrev !== prevEl) {
				if (prevEl) {
					prevEl.after(existing);
				} else {
					containerEl.prepend(existing);
				}
			}
			prevEl = existing;
		} else {
			const row = createRow(reminder);
			row.addClass('ar-row-inserting');
			requestAnimationFrame(() => {
				requestAnimationFrame(() => row.removeClass('ar-row-inserting'));
			});
			if (prevEl) {
				prevEl.after(row);
			} else {
				containerEl.prepend(row);
			}
			rowMap.set(reminder.id, row);
			prevEl = row;
		}
	}

	if (newReminders.length === 0 && !containerEl.querySelector('.ar-apple-empty')) {
		rowMap.clear();
		const el = containerEl.createDiv({ cls: 'ar-apple-empty' });
		const icon = el.createSpan();
		setIcon(icon, 'circle-check');
		el.createEl('p', { text: 'No reminders' });
	}

	setReminders(newReminders);
	containerEl.scrollTop = scrollTop;
}
