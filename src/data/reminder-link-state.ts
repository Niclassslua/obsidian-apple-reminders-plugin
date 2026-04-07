import type { ReminderStateModel } from './reminders-backend';
import { readAppleScriptRecordField } from './applescript-parser';

/**
 * Parses one reminder record from native helper JSON (`states`, `set-completed`).
 * Kept aligned with {@link parseReminderLinkState} for AppleScript-shaped records; backend contract tests assert parity.
 */
export function parseNativeCliReminderRecord(raw: unknown): ReminderStateModel | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	if (r.missing === true) return null;
	const id = r.id != null ? String(r.id) : '';
	if (!id) return null;
	const name = r.name != null ? String(r.name) : '';
	const dueDate =
		r.dueDate && r.dueDate !== 'missing value' ? String(r.dueDate) : undefined;
	const body = r.body && r.body !== 'missing value' ? String(r.body) : undefined;
	const listName = r.listName && r.listName !== 'missing value' ? String(r.listName) : undefined;
	const pr = r.priority;
	const priority =
		typeof pr === 'number'
			? pr
			: typeof pr === 'string' && /^-?\d+$/.test(pr.trim())
				? parseInt(pr, 10)
				: undefined;
	return {
		id,
		name,
		completed: Boolean(r.completed),
		dueDate,
		priority,
		body,
		listName,
	};
}

export interface ReminderLinkState {
	id: string;
	name: string;
	completed: boolean;
	dueDate?: string;
	priority?: number;
	body?: string;
	listName?: string;
}

export function parseReminderLinkState(raw: unknown): ReminderLinkState | null {
	if (!raw || typeof raw !== 'object') return null;
	const record = raw as Record<string, unknown>;
	if (readAppleScriptRecordField(record, 'missing') === true) return null;
	const idValue = readAppleScriptRecordField(record, 'id');
	const id = idValue != null ? String(idValue) : '';
	if (!id) return null;
	const nameValue = readAppleScriptRecordField(record, 'name');
	const name = nameValue != null ? String(nameValue) : '';
	const dueDateValue = readAppleScriptRecordField(record, 'dueDate');
	const bodyValue = readAppleScriptRecordField(record, 'body');
	const listNameValue = readAppleScriptRecordField(record, 'listName');
	const priorityValue = readAppleScriptRecordField(record, 'priority');
	const completedValue = readAppleScriptRecordField(record, 'completed');
	const parsedPriority =
		typeof priorityValue === 'number'
			? priorityValue
			: typeof priorityValue === 'string' && /^-?\d+$/.test(String(priorityValue).trim())
				? parseInt(String(priorityValue), 10)
				: undefined;
	return {
		id,
		name,
		completed: Boolean(completedValue),
		dueDate: dueDateValue && dueDateValue !== 'missing value' ? String(dueDateValue) : undefined,
		priority: parsedPriority,
		body: bodyValue && bodyValue !== 'missing value' ? String(bodyValue) : undefined,
		listName: listNameValue && listNameValue !== 'missing value' ? String(listNameValue) : undefined,
	};
}

export function fromBackendReminderState(raw: ReminderStateModel | null | undefined): ReminderLinkState | null {
	if (!raw) return null;
	const id = String(raw.id ?? '').trim();
	if (!id) return null;
	return {
		id,
		name: raw.name ?? '',
		completed: Boolean(raw.completed),
		dueDate: raw.dueDate ?? undefined,
		priority: raw.priority,
		body: raw.body ?? undefined,
		listName: raw.listName ?? undefined,
	};
}
