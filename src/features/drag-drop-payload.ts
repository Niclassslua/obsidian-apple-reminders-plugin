import type { ReminderModel } from '../models/shared.models';

export const REMINDER_DRAG_MIME = 'application/x-obsidian-apple-reminders';

export interface DragReminder {
	id: string;
	name: string;
	listName: string;
	completed?: boolean;
	dueDate?: string;
	priority?: number;
	body?: string;
}

export interface ReminderDragPayload {
	kind: 'reminders';
	reminders: DragReminder[];
	listName?: string;
	source?: 'reminder-row' | 'list-row';
	createdAt: number;
}

export function toDragReminder(reminder: ReminderModel, listName: string): DragReminder {
	return {
		id: reminder.id,
		name: reminder.name,
		listName,
		completed: reminder.completed,
		dueDate: reminder['due date'],
		priority: reminder.priority,
		body: reminder.body,
	};
}

export function buildReminderDragPayload(
	reminders: DragReminder[],
	overrides?: Partial<Pick<ReminderDragPayload, 'listName' | 'source'>>,
): ReminderDragPayload {
	return {
		kind: 'reminders',
		reminders,
		listName: overrides?.listName,
		source: overrides?.source,
		createdAt: Date.now(),
	};
}

export function writeReminderDragPayload(event: DragEvent, payload: ReminderDragPayload): void {
	const transfer = event.dataTransfer;
	if (!transfer) return;

	transfer.effectAllowed = 'copy';
	transfer.setData(REMINDER_DRAG_MIME, JSON.stringify(payload));
	transfer.setData('text/plain', payload.reminders.map((r) => r.name).join('\n'));
}

export function hasReminderDragType(event: DragEvent): boolean {
	const types = event.dataTransfer?.types;
	if (!types) return false;
	return Array.from(types).includes(REMINDER_DRAG_MIME);
}

export function readReminderDragPayload(event: DragEvent): ReminderDragPayload | null {
	const transfer = event.dataTransfer;
	if (!transfer) return null;

	const raw = transfer.getData(REMINDER_DRAG_MIME);
	if (!raw) return null;

	try {
		const parsed = JSON.parse(raw) as ReminderDragPayload;
		if (!parsed || parsed.kind !== 'reminders' || !Array.isArray(parsed.reminders)) return null;
		return parsed;
	} catch {
		return null;
	}
}
