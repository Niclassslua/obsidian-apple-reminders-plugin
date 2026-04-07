import { describe, expect, it } from 'vitest';
import { dropRemindersListFromSnapshot } from '../src/data/reminders-data.service';
import type { RemindersCacheSnapshot } from '../src/data/file-cache-store';

describe('dropRemindersListFromSnapshot', () => {
	it('removes one list entry and preserves others', () => {
		const a = { id: '1', name: 'A', completed: false };
		const b = { id: '2', name: 'B', completed: false };
		const snapshot: RemindersCacheSnapshot = {
			version: 1,
			generatedAt: 0,
			lists: [],
			remindersByListName: {
				Work: [a],
				Home: [b],
			},
		};
		const next = dropRemindersListFromSnapshot(snapshot, 'Work');
		expect(next?.remindersByListName?.Work).toBeUndefined();
		expect(next?.remindersByListName?.Home).toEqual([b]);
		expect(snapshot.remindersByListName?.Work).toEqual([a]);
	});

	it('returns the same reference when the list is not cached', () => {
		const snapshot: RemindersCacheSnapshot = {
			version: 1,
			generatedAt: 0,
			lists: [],
			remindersByListName: {},
		};
		expect(dropRemindersListFromSnapshot(snapshot, 'Missing')).toBe(snapshot);
	});

	it('returns null when snapshot is null', () => {
		expect(dropRemindersListFromSnapshot(null, 'Work')).toBeNull();
	});
});
