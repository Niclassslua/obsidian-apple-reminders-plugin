import { describe, it, expect } from 'vitest';
import {
	parseReminderLinkState,
	fromBackendReminderState,
	parseNativeCliReminderRecord,
} from '../src/data/reminder-link-state';

describe('parseReminderLinkState', () => {
	it('returns null for null input', () => {
		expect(parseReminderLinkState(null)).toBeNull();
	});

	it('returns null for non-object input', () => {
		expect(parseReminderLinkState('string')).toBeNull();
		expect(parseReminderLinkState(42)).toBeNull();
	});

	it('returns null when missing flag is true', () => {
		expect(parseReminderLinkState({ missing: true })).toBeNull();
	});

	it('returns null when no id field', () => {
		expect(parseReminderLinkState({ name: 'Test' })).toBeNull();
	});

	it('returns null when id is empty string', () => {
		expect(parseReminderLinkState({ id: '' })).toBeNull();
	});

	it('parses minimal valid record', () => {
		const result = parseReminderLinkState({ id: 'abc123', name: 'Buy milk' });
		expect(result).not.toBeNull();
		expect(result!.id).toBe('abc123');
		expect(result!.name).toBe('Buy milk');
		expect(result!.completed).toBe(false);
	});

	it('parses fully-populated record', () => {
		const result = parseReminderLinkState({
			id: 'id-1',
			name: 'Walk dog',
			completed: true,
			dueDate: 'Saturday, April 5, 2025 at 9:00:00 AM',
			priority: 5,
			body: 'bring leash',
			listName: 'Personal',
		});
		expect(result).not.toBeNull();
		expect(result!.id).toBe('id-1');
		expect(result!.name).toBe('Walk dog');
		expect(result!.completed).toBe(true);
		expect(result!.dueDate).toBe('Saturday, April 5, 2025 at 9:00:00 AM');
		expect(result!.priority).toBe(5);
		expect(result!.body).toBe('bring leash');
		expect(result!.listName).toBe('Personal');
	});

	it('coerces completed to boolean', () => {
		expect(parseReminderLinkState({ id: 'x', completed: 1 })!.completed).toBe(true);
		expect(parseReminderLinkState({ id: 'x', completed: 0 })!.completed).toBe(false);
		expect(parseReminderLinkState({ id: 'x', completed: 'yes' })!.completed).toBe(true);
	});

	it('returns undefined dueDate when value is "missing value"', () => {
		const result = parseReminderLinkState({ id: 'x', dueDate: 'missing value' });
		expect(result!.dueDate).toBeUndefined();
	});

	it('returns undefined body when value is "missing value"', () => {
		const result = parseReminderLinkState({ id: 'x', body: 'missing value' });
		expect(result!.body).toBeUndefined();
	});

	it('returns undefined listName when value is "missing value"', () => {
		const result = parseReminderLinkState({ id: 'x', listName: 'missing value' });
		expect(result!.listName).toBeUndefined();
	});

	it('parses numeric string priority as integer', () => {
		const result = parseReminderLinkState({ id: 'x', priority: '5' });
		expect(result!.priority).toBe(5);
	});

	it('returns undefined priority for float string (not integer)', () => {
		const result = parseReminderLinkState({ id: 'x', priority: '5.5' });
		expect(result!.priority).toBeUndefined();
	});

	it('returns undefined priority for non-numeric string', () => {
		const result = parseReminderLinkState({ id: 'x', priority: 'high' });
		expect(result!.priority).toBeUndefined();
	});

	it('accepts negative numeric string priority', () => {
		const result = parseReminderLinkState({ id: 'x', priority: '-1' });
		expect(result!.priority).toBe(-1);
	});
});

describe('parseNativeCliReminderRecord', () => {
	it('returns null for non-object input', () => {
		expect(parseNativeCliReminderRecord(null)).toBeNull();
		expect(parseNativeCliReminderRecord('x')).toBeNull();
	});

	it('returns null when missing is true', () => {
		expect(parseNativeCliReminderRecord({ missing: true, id: 'x' })).toBeNull();
	});

	it('parses minimal native helper record', () => {
		const m = parseNativeCliReminderRecord({ id: 'n1', name: 'Task', completed: false });
		expect(m).not.toBeNull();
		expect(m!.id).toBe('n1');
		expect(m!.name).toBe('Task');
		expect(m!.completed).toBe(false);
	});
});

describe('fromBackendReminderState', () => {
	it('returns null for null input', () => {
		expect(fromBackendReminderState(null)).toBeNull();
	});

	it('returns null for undefined input', () => {
		expect(fromBackendReminderState(undefined)).toBeNull();
	});

	it('returns null for empty id', () => {
		expect(fromBackendReminderState({ id: '', name: 'x', completed: false })).toBeNull();
	});

	it('returns null for whitespace-only id', () => {
		expect(fromBackendReminderState({ id: '   ', name: 'x', completed: false })).toBeNull();
	});

	it('maps a valid model to a ReminderLinkState', () => {
		const result = fromBackendReminderState({
			id: 'abc',
			name: 'Buy milk',
			completed: false,
			dueDate: '2025-01-01',
			priority: 3,
			body: 'notes',
			listName: 'Groceries',
		});
		expect(result).not.toBeNull();
		expect(result!.id).toBe('abc');
		expect(result!.name).toBe('Buy milk');
		expect(result!.completed).toBe(false);
		expect(result!.dueDate).toBe('2025-01-01');
		expect(result!.priority).toBe(3);
		expect(result!.body).toBe('notes');
		expect(result!.listName).toBe('Groceries');
	});

	it('preserves undefined optional fields', () => {
		const result = fromBackendReminderState({ id: 'abc', name: 'x', completed: false });
		expect(result!.dueDate).toBeUndefined();
		expect(result!.priority).toBeUndefined();
		expect(result!.body).toBeUndefined();
		expect(result!.listName).toBeUndefined();
	});
});
