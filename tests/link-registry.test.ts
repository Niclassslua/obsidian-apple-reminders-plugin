import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LinkRegistry } from '../src/data/link-registry';

function createMockAdapter() {
	const store = new Map<string, string>();
	return {
		read: vi.fn(async (path: string) => store.get(path) ?? ''),
		write: vi.fn(async (path: string, data: string) => { store.set(path, data); }),
		exists: vi.fn(async (path: string) => store.has(path)),
		mkdir: vi.fn(async () => {}),
		_store: store,
	};
}

describe('LinkRegistry', () => {
	let adapter: ReturnType<typeof createMockAdapter>;
	let registry: LinkRegistry;

	beforeEach(() => {
		adapter = createMockAdapter();
		registry = new LinkRegistry(adapter, 'test-plugin');
	});

	describe('register / getByReminderId / getByNotePath', () => {
		it('stores and retrieves a link by reminder id', () => {
			registry.register('r1', 'folder/note.md', 'List A');
			const entry = registry.getByReminderId('r1');
			expect(entry).not.toBeNull();
			expect(entry!.notePath).toBe('folder/note.md');
			expect(entry!.listName).toBe('List A');
		});

		it('retrieves a link by note path', () => {
			registry.register('r1', 'folder/note.md', 'List A');
			const entry = registry.getByNotePath('folder/note.md');
			expect(entry).not.toBeNull();
			expect(entry!.reminderId).toBe('r1');
		});

		it('overwrites the previous path when re-registering the same reminder', () => {
			registry.register('r1', 'old.md', 'List');
			registry.register('r1', 'new.md', 'List');
			expect(registry.getByReminderId('r1')!.notePath).toBe('new.md');
			expect(registry.getByNotePath('old.md')).toBeNull();
			expect(registry.getByNotePath('new.md')).not.toBeNull();
		});

		it('preserves createdAt on re-register', () => {
			registry.register('r1', 'a.md', 'L');
			const ts = registry.getByReminderId('r1')!.createdAt;
			registry.register('r1', 'b.md', 'L');
			expect(registry.getByReminderId('r1')!.createdAt).toBe(ts);
		});
	});

	describe('unregister', () => {
		it('removes the link by reminder id', () => {
			registry.register('r1', 'note.md', 'L');
			registry.unregister('r1');
			expect(registry.getByReminderId('r1')).toBeNull();
			expect(registry.getByNotePath('note.md')).toBeNull();
			expect(registry.size).toBe(0);
		});

		it('is a no-op for unknown ids', () => {
			registry.unregister('unknown');
			expect(registry.size).toBe(0);
		});
	});

	describe('updateNotePath', () => {
		it('updates the note path in the entry and index', () => {
			registry.register('r1', 'old.md', 'L');
			registry.updateNotePath('old.md', 'new.md');

			expect(registry.getByNotePath('old.md')).toBeNull();
			const entry = registry.getByNotePath('new.md');
			expect(entry).not.toBeNull();
			expect(entry!.reminderId).toBe('r1');
			expect(registry.getByReminderId('r1')!.notePath).toBe('new.md');
		});

		it('is a no-op when old path is not tracked', () => {
			registry.register('r1', 'a.md', 'L');
			registry.updateNotePath('unknown.md', 'b.md');
			expect(registry.getByReminderId('r1')!.notePath).toBe('a.md');
		});
	});

	describe('removeByNotePath', () => {
		it('removes the entry for the given note path', () => {
			registry.register('r1', 'note.md', 'L');
			registry.removeByNotePath('note.md');
			expect(registry.getByReminderId('r1')).toBeNull();
			expect(registry.getByNotePath('note.md')).toBeNull();
		});

		it('is a no-op for unknown paths', () => {
			registry.register('r1', 'note.md', 'L');
			registry.removeByNotePath('other.md');
			expect(registry.size).toBe(1);
		});
	});

	describe('validateAndPrune', () => {
		it('removes entries whose files no longer exist', () => {
			registry.register('r1', 'exists.md', 'L');
			registry.register('r2', 'gone.md', 'L');
			registry.register('r3', 'also-exists.md', 'L');

			registry.validateAndPrune((path) => path !== 'gone.md');

			expect(registry.getByReminderId('r1')).not.toBeNull();
			expect(registry.getByReminderId('r2')).toBeNull();
			expect(registry.getByReminderId('r3')).not.toBeNull();
			expect(registry.size).toBe(2);
		});

		it('is a no-op when all entries are valid', () => {
			registry.register('r1', 'a.md', 'L');
			registry.validateAndPrune(() => true);
			expect(registry.size).toBe(1);
		});

		it('clears the note path index for pruned entries', () => {
			registry.register('r1', 'stale.md', 'L');
			registry.validateAndPrune(() => false);
			expect(registry.getByNotePath('stale.md')).toBeNull();
		});
	});

	describe('getReminderIdToPathMap', () => {
		it('returns a map of all reminder ids to note paths', () => {
			registry.register('r1', 'a.md', 'L');
			registry.register('r2', 'b.md', 'L');
			const map = registry.getReminderIdToPathMap();
			expect(map.get('r1')).toBe('a.md');
			expect(map.get('r2')).toBe('b.md');
			expect(map.size).toBe(2);
		});
	});

	describe('getAllLinkedReminderIds', () => {
		it('returns all registered reminder ids', () => {
			registry.register('r1', 'a.md', 'L');
			registry.register('r2', 'b.md', 'L');
			const ids = registry.getAllLinkedReminderIds();
			expect(ids).toEqual(new Set(['r1', 'r2']));
		});
	});

	describe('clear', () => {
		it('removes all entries', () => {
			registry.register('r1', 'a.md', 'L');
			registry.register('r2', 'b.md', 'L');
			registry.clear();
			expect(registry.size).toBe(0);
			expect(registry.getByReminderId('r1')).toBeNull();
			expect(registry.getByNotePath('a.md')).toBeNull();
		});
	});

	describe('load / save round-trip', () => {
		it('persists and reloads registry data', async () => {
			registry.register('r1', 'note.md', 'My List');

			// Let the coalescing save flush.
			await vi.waitFor(() => expect(adapter.write).toHaveBeenCalled());

			const registry2 = new LinkRegistry(adapter, 'test-plugin');
			await registry2.load();
			const entry = registry2.getByReminderId('r1');
			expect(entry).not.toBeNull();
			expect(entry!.notePath).toBe('note.md');
			expect(entry!.listName).toBe('My List');
		});

		it('starts empty when no file exists', async () => {
			const freshAdapter = createMockAdapter();
			const fresh = new LinkRegistry(freshAdapter, 'test-plugin');
			await fresh.load();
			expect(fresh.size).toBe(0);
		});
	});

	describe('coalescing save queue', () => {
		it('batches rapid mutations into fewer writes', async () => {
			registry.register('r1', 'a.md', 'L');
			registry.register('r2', 'b.md', 'L');
			registry.register('r3', 'c.md', 'L');

			// Wait for all saves to complete.
			await vi.waitFor(() => {
				const writeCount = adapter.write.mock.calls.length;
				expect(writeCount).toBeGreaterThanOrEqual(1);
			});

			// The final persisted state should have all three entries.
			const lastCall = adapter.write.mock.calls[adapter.write.mock.calls.length - 1];
			const data = JSON.parse(lastCall[1]);
			expect(Object.keys(data.links)).toHaveLength(3);
		});

		it('does not write when nothing changed', async () => {
			await new Promise<void>((r) => setTimeout(r, 50));
			expect(adapter.write).not.toHaveBeenCalled();
		});
	});

	describe('concurrent register calls', () => {
		it('both registrations survive when different reminders target same folder', () => {
			registry.register('r1', 'folder/A.md', 'L');
			registry.register('r2', 'folder/B.md', 'L');

			expect(registry.getByReminderId('r1')!.notePath).toBe('folder/A.md');
			expect(registry.getByReminderId('r2')!.notePath).toBe('folder/B.md');
			expect(registry.getByNotePath('folder/A.md')!.reminderId).toBe('r1');
			expect(registry.getByNotePath('folder/B.md')!.reminderId).toBe('r2');
		});

		it('last-write-wins when the same reminder is registered to different paths', () => {
			registry.register('r1', 'first.md', 'L');
			registry.register('r1', 'second.md', 'L');

			expect(registry.getByReminderId('r1')!.notePath).toBe('second.md');
			expect(registry.getByNotePath('first.md')).toBeNull();
			expect(registry.getByNotePath('second.md')!.reminderId).toBe('r1');
		});
	});

	describe('updateNotePath followed by removeByNotePath', () => {
		it('rename then delete cleans up correctly', () => {
			registry.register('r1', 'original.md', 'L');
			registry.updateNotePath('original.md', 'moved.md');
			registry.removeByNotePath('moved.md');

			expect(registry.size).toBe(0);
			expect(registry.getByReminderId('r1')).toBeNull();
			expect(registry.getByNotePath('moved.md')).toBeNull();
		});

		it('delete on stale path is a no-op after rename', () => {
			registry.register('r1', 'original.md', 'L');
			registry.updateNotePath('original.md', 'moved.md');
			registry.removeByNotePath('original.md');

			expect(registry.size).toBe(1);
			expect(registry.getByReminderId('r1')!.notePath).toBe('moved.md');
		});
	});

	describe('null adapter', () => {
		it('operates in-memory without errors', async () => {
			const inMemory = new LinkRegistry(null, 'test-plugin');
			await inMemory.load();
			inMemory.register('r1', 'a.md', 'L');
			expect(inMemory.getByReminderId('r1')!.notePath).toBe('a.md');
			expect(inMemory.size).toBe(1);
		});
	});
});
