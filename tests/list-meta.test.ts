import { describe, expect, it } from 'vitest';
import { findListMetaByNameInLists } from '../src/data/reminders-data.service';
import type { ListModel } from '../src/models/shared.models';

describe('findListMetaByNameInLists', () => {
	const lists: ListModel[] = [
		{ name: 'Work', id: 'id-work', color: '#FF0000' },
		{ name: 'Personal', id: 'id-p', color: '#00FF00' },
	];

	it('returns null for empty name', () => {
		expect(findListMetaByNameInLists(lists, '')).toBeNull();
		expect(findListMetaByNameInLists(lists, '   ')).toBeNull();
	});

	it('returns null for undefined lists', () => {
		expect(findListMetaByNameInLists(undefined, 'Work')).toBeNull();
	});

	it('matches by exact list name', () => {
		expect(findListMetaByNameInLists(lists, 'Work')?.id).toBe('id-work');
		expect(findListMetaByNameInLists(lists, 'Personal')?.name).toBe('Personal');
	});

	it('trims whitespace in name', () => {
		expect(findListMetaByNameInLists(lists, '  Work  ')?.id).toBe('id-work');
	});

	it('returns null when no match', () => {
		expect(findListMetaByNameInLists(lists, 'Missing')).toBeNull();
	});
});
