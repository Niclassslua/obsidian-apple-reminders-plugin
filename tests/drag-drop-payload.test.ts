import { describe, it, expect } from 'vitest';
import {
	REMINDER_DRAG_MIME,
	toDragReminder,
	buildReminderDragPayload,
	readReminderDragPayload,
} from '../src/features/drag-drop-payload';
import type { ReminderModel } from '../src/models/shared.models';

describe('REMINDER_DRAG_MIME', () => {
	it('has the expected MIME type string', () => {
		expect(REMINDER_DRAG_MIME).toBe('application/x-obsidian-apple-reminders');
	});
});

describe('toDragReminder', () => {
	it('maps ReminderModel to DragReminder', () => {
		const reminder: ReminderModel = {
			id: 'reminder-1',
			name: 'Buy groceries',
			completed: false,
			'due date': 'Saturday, April 5, 2025 at 9:00:00 AM',
			priority: 5,
			body: 'milk, eggs',
		};
		const result = toDragReminder(reminder, 'Personal');
		expect(result.id).toBe('reminder-1');
		expect(result.name).toBe('Buy groceries');
		expect(result.listName).toBe('Personal');
		expect(result.completed).toBe(false);
		expect(result.dueDate).toBe('Saturday, April 5, 2025 at 9:00:00 AM');
		expect(result.priority).toBe(5);
		expect(result.body).toBe('milk, eggs');
	});

	it('maps reminder["due date"] (with space) to dueDate (camelCase)', () => {
		const reminder: ReminderModel = {
			id: 'r1',
			name: 'Test',
			completed: false,
			'due date': '2025-01-01',
		};
		const result = toDragReminder(reminder, 'List');
		expect(result.dueDate).toBe('2025-01-01');
	});

	it('leaves optional fields undefined when absent', () => {
		const reminder: ReminderModel = { id: 'r1', name: 'Test', completed: false };
		const result = toDragReminder(reminder, 'List');
		expect(result.dueDate).toBeUndefined();
		expect(result.priority).toBeUndefined();
		expect(result.body).toBeUndefined();
	});
});

describe('buildReminderDragPayload', () => {
	it('returns kind "reminders"', () => {
		const result = buildReminderDragPayload([]);
		expect(result.kind).toBe('reminders');
	});

	it('preserves reminders array', () => {
		const reminders = [{ id: '1', name: 'A', listName: 'L', completed: false }];
		const result = buildReminderDragPayload(reminders);
		expect(result.reminders).toEqual(reminders);
	});

	it('sets createdAt close to Date.now()', () => {
		const before = Date.now();
		const result = buildReminderDragPayload([]);
		const after = Date.now();
		expect(result.createdAt).toBeGreaterThanOrEqual(before);
		expect(result.createdAt).toBeLessThanOrEqual(after);
	});

	it('sets listName and source from overrides', () => {
		const result = buildReminderDragPayload([], { listName: 'Work', source: 'reminder-row' });
		expect(result.listName).toBe('Work');
		expect(result.source).toBe('reminder-row');
	});

	it('leaves listName and source undefined when overrides not provided', () => {
		const result = buildReminderDragPayload([]);
		expect(result.listName).toBeUndefined();
		expect(result.source).toBeUndefined();
	});

	it('works with empty reminders array', () => {
		const result = buildReminderDragPayload([]);
		expect(result.reminders).toEqual([]);
	});
});

describe('readReminderDragPayload', () => {
	function makeDragEvent(data: Record<string, string>): DragEvent {
		return {
			dataTransfer: {
				getData: (type: string) => data[type] ?? '',
			},
		} as unknown as DragEvent;
	}

	it('returns null when dataTransfer is null', () => {
		const event = { dataTransfer: null } as unknown as DragEvent;
		expect(readReminderDragPayload(event)).toBeNull();
	});

	it('returns null when no reminder MIME data', () => {
		const event = makeDragEvent({ 'text/plain': 'hello' });
		expect(readReminderDragPayload(event)).toBeNull();
	});

	it('returns parsed payload for valid JSON', () => {
		const payload = {
			kind: 'reminders' as const,
			reminders: [{ id: '1', name: 'A', listName: 'L', completed: false }],
			createdAt: Date.now(),
		};
		const event = makeDragEvent({ [REMINDER_DRAG_MIME]: JSON.stringify(payload) });
		const result = readReminderDragPayload(event);
		expect(result).not.toBeNull();
		expect(result!.kind).toBe('reminders');
		expect(result!.reminders).toHaveLength(1);
	});

	it('returns null when kind is not "reminders"', () => {
		const payload = { kind: 'something-else', reminders: [], createdAt: 0 };
		const event = makeDragEvent({ [REMINDER_DRAG_MIME]: JSON.stringify(payload) });
		expect(readReminderDragPayload(event)).toBeNull();
	});

	it('returns null when reminders is not an array', () => {
		const payload = { kind: 'reminders', reminders: 'not-array', createdAt: 0 };
		const event = makeDragEvent({ [REMINDER_DRAG_MIME]: JSON.stringify(payload) });
		expect(readReminderDragPayload(event)).toBeNull();
	});

	it('returns null for malformed JSON', () => {
		const event = makeDragEvent({ [REMINDER_DRAG_MIME]: '{not valid json' });
		expect(readReminderDragPayload(event)).toBeNull();
	});
});
