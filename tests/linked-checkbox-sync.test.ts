import { describe, it, expect, vi } from 'vitest';

// Mock the data service before it pulls in node-osascript
vi.mock('../src/data/reminders-data.service', () => ({
	RemindersDataService: {
		setReminderCompletedById: vi.fn(),
		getReminderStatesByIds: vi.fn(),
	},
}));

import {
	getCheckboxStateMap,
	computeChangedCheckboxes,
	applyRefreshToContent,
} from '../src/features/linked-checkbox-sync';
import { parseLinkedReminderRefs } from '../src/features/reminder-markdown';
import type { ReminderLinkState } from '../src/data/reminder-link-state';
import type { ReminderCardSource } from '../src/features/reminder-markdown';

// Helper: simple merge callback that marks orphaned when state is null
function mergeStateIntoCardSource(source: ReminderCardSource, state: ReminderLinkState | null): ReminderCardSource {
	if (!state) return { ...source, orphaned: true };
	return { ...source, title: state.name };
}

describe('getCheckboxStateMap', () => {
	it('returns empty map for content with no checkboxes', () => {
		const map = getCheckboxStateMap('# Heading\nSome text');
		expect(map.size).toBe(0);
	});

	it('returns Map with false for single unchecked checkbox', () => {
		const map = getCheckboxStateMap('- [ ] Task <!-- reminder-id: id-1 -->');
		expect(map.get('id-1')).toBe(false);
	});

	it('returns Map with true for single checked checkbox', () => {
		const map = getCheckboxStateMap('- [x] Task <!-- reminder-id: id-1 -->');
		expect(map.get('id-1')).toBe(true);
	});

	it('handles multiple checkboxes', () => {
		const content = [
			'- [ ] First <!-- reminder-id: id-1 -->',
			'- [x] Second <!-- reminder-id: id-2 -->',
		].join('\n');
		const map = getCheckboxStateMap(content);
		expect(map.get('id-1')).toBe(false);
		expect(map.get('id-2')).toBe(true);
	});

	it('does not include cards in the state map', () => {
		const content = ['```apple-reminder', 'id: card-1', '```'].join('\n');
		const map = getCheckboxStateMap(content);
		expect(map.has('card-1')).toBe(false);
	});
});

describe('computeChangedCheckboxes', () => {
	it('returns empty array when nothing changed', () => {
		const refs = parseLinkedReminderRefs('- [x] Task <!-- reminder-id: id-1 -->');
		const prev = new Map([['id-1', true]]);
		const next = new Map([['id-1', true]]);
		expect(computeChangedCheckboxes(refs, prev, next)).toHaveLength(0);
	});

	it('returns checkbox when state changed', () => {
		const refs = parseLinkedReminderRefs('- [x] Task <!-- reminder-id: id-1 -->');
		const prev = new Map([['id-1', false]]);
		const next = new Map([['id-1', true]]);
		const changed = computeChangedCheckboxes(refs, prev, next);
		expect(changed).toHaveLength(1);
		expect(changed[0].id).toBe('id-1');
	});

	it('ignores checkboxes not in previousState', () => {
		const refs = parseLinkedReminderRefs('- [x] Task <!-- reminder-id: id-new -->');
		const prev = new Map<string, boolean>(); // empty
		const next = new Map([['id-new', true]]);
		expect(computeChangedCheckboxes(refs, prev, next)).toHaveLength(0);
	});

	it('returns empty array when previousState is empty', () => {
		const refs = parseLinkedReminderRefs('- [ ] Task <!-- reminder-id: id-1 -->');
		expect(computeChangedCheckboxes(refs, new Map(), new Map())).toHaveLength(0);
	});

	it('returns all changed checkboxes when multiple changed', () => {
		const content = [
			'- [ ] First <!-- reminder-id: id-1 -->',
			'- [ ] Second <!-- reminder-id: id-2 -->',
		].join('\n');
		const refs = parseLinkedReminderRefs(content);
		const prev = new Map([['id-1', true], ['id-2', true]]);
		const next = new Map([['id-1', false], ['id-2', false]]);
		const changed = computeChangedCheckboxes(refs, prev, next);
		expect(changed).toHaveLength(2);
	});
});

describe('applyRefreshToContent', () => {
	const defaultOptions = {
		shouldPull: true,
		behavior: 'keep' as const,
		mergeStateIntoCardSource,
	};

	it('marks checkbox as orphaned when state is null', () => {
		const content = '- [ ] Task <!-- reminder-id: id-1 -->';
		const refs = parseLinkedReminderRefs(content);
		const states: Record<string, ReminderLinkState | null> = { 'id-1': null };
		const result = applyRefreshToContent(content, refs, states, defaultOptions);
		expect(result).toContain('⚠️');
	});

	it('updates checkbox state when shouldPull is true and states differ', () => {
		const content = '- [ ] Task <!-- reminder-id: id-1 -->';
		const refs = parseLinkedReminderRefs(content);
		const states: Record<string, ReminderLinkState | null> = {
			'id-1': { id: 'id-1', name: 'Task', completed: true },
		};
		const result = applyRefreshToContent(content, refs, states, defaultOptions);
		expect(result).toContain('[x]');
	});

	it('updates to unchecked when reminder is not completed', () => {
		const content = '- [x] Task <!-- reminder-id: id-1 -->';
		const refs = parseLinkedReminderRefs(content);
		const states: Record<string, ReminderLinkState | null> = {
			'id-1': { id: 'id-1', name: 'Task', completed: false },
		};
		const result = applyRefreshToContent(content, refs, states, defaultOptions);
		expect(result).toContain('[ ]');
	});

	it('removes line when behavior is "remove" and reminder is completed', () => {
		const content = [
			'- [x] Task <!-- reminder-id: id-1 -->',
			'Other line',
		].join('\n');
		const refs = parseLinkedReminderRefs(content);
		const states: Record<string, ReminderLinkState | null> = {
			'id-1': { id: 'id-1', name: 'Task', completed: true },
		};
		const result = applyRefreshToContent(content, refs, states, {
			...defaultOptions,
			behavior: 'remove',
		});
		expect(result).not.toContain('id-1');
		expect(result).toContain('Other line');
	});

	it('clears orphan marker when state is found', () => {
		const orphanLine = `- [ ] ⚠️ Task <!-- reminder-id: id-1 --> <!-- reminder-orphaned -->`;
		const refs = parseLinkedReminderRefs(orphanLine);
		const states: Record<string, ReminderLinkState | null> = {
			'id-1': { id: 'id-1', name: 'Task', completed: false },
		};
		const result = applyRefreshToContent(orphanLine, refs, states, {
			...defaultOptions,
			shouldPull: false,
		});
		expect(result).not.toContain('reminder-orphaned');
	});

	it('updates card source with orphaned: true when state is null', () => {
		const cardContent = ['```apple-reminder', 'id: card-1', 'style: markdown', '```'].join('\n');
		const refs = parseLinkedReminderRefs(cardContent);
		const states: Record<string, ReminderLinkState | null> = { 'card-1': null };
		const result = applyRefreshToContent(cardContent, refs, states, defaultOptions);
		expect(result).toContain('orphaned');
	});

	it('removes card block when behavior is "remove" and card is completed', () => {
		const before = 'Line before';
		const cardContent = ['```apple-reminder', 'id: card-1', 'style: markdown', '```'].join('\n');
		const after = 'Line after';
		const content = [before, cardContent, after].join('\n');
		const refs = parseLinkedReminderRefs(content);
		const states: Record<string, ReminderLinkState | null> = {
			'card-1': { id: 'card-1', name: 'Card Task', completed: true },
		};
		const result = applyRefreshToContent(content, refs, states, {
			...defaultOptions,
			behavior: 'remove',
		});
		expect(result).toContain('Line before');
		expect(result).toContain('Line after');
		expect(result).not.toContain('card-1');
	});

	it('updates card from state when shouldPull is true', () => {
		const cardContent = ['```apple-reminder', 'id: card-1', 'style: markdown', '```'].join('\n');
		const refs = parseLinkedReminderRefs(cardContent);
		const states: Record<string, ReminderLinkState | null> = {
			'card-1': { id: 'card-1', name: 'Updated Name', completed: false },
		};
		const result = applyRefreshToContent(cardContent, refs, states, defaultOptions);
		expect(result).toContain('Updated Name');
	});
});
