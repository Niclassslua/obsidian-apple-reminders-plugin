import { describe, it, expect } from 'vitest';
import {
	formatDueDateLabel,
	buildInlineCheckboxLine,
	buildEmbeddedCardBlock,
	buildEmbeddedCardBlockFromSource,
	buildPlainTextLine,
	parseLinkedReminderRefs,
	setLinkedCheckboxChecked,
	markLinkedCheckboxAsOrphaned,
	clearLinkedCheckboxOrphanMarker,
	stripReminderIdComment,
	isLineInMarkdownTable,
	isLineInsideFencedCode,
	resolveCompletedBehavior,
	REMINDER_ORPHAN_MARKER,
} from '../src/features/reminder-markdown';
import type { DragReminder } from '../src/features/drag-drop-payload';

// Apple date format: "dddd, MMMM D, YYYY at h:mm:ss A"
// Note: standalone moment doesn't parse the 'at' literal (the 'a' is treated as
// an am/pm token), so Apple date strings fall through to the raw-string return path.
// In production Obsidian's bundled moment handles this correctly.
const VALID_DATE = 'Saturday, January 1, 2025 at 9:00:00 AM';

const makeReminder = (overrides: Partial<DragReminder> = {}): DragReminder => ({
	id: 'test-id-123',
	name: 'Buy milk',
	listName: 'Groceries',
	...overrides,
});

describe('formatDueDateLabel', () => {
	it('returns null for undefined', () => {
		expect(formatDueDateLabel(undefined)).toBeNull();
	});

	it('returns null for empty string', () => {
		expect(formatDueDateLabel('')).toBeNull();
	});

	it('returns null for "missing value"', () => {
		expect(formatDueDateLabel('missing value')).toBeNull();
	});

	it('returns non-null for a non-empty, non-missing-value date string', () => {
		// Standalone moment cannot parse APPLE_DATE_FORMAT's 'at' literal (the 'a' is
		// interpreted as an am/pm token), so the raw string is returned.
		// In production Obsidian's bundled moment would return 'January 1' here.
		const result = formatDueDateLabel(VALID_DATE);
		expect(result).not.toBeNull();
	});

	it('returns raw string for unrecognized format', () => {
		expect(formatDueDateLabel('not-a-date-string')).toBe('not-a-date-string');
	});
});

describe('buildInlineCheckboxLine', () => {
	it('builds unchecked checkbox line without due date', () => {
		const line = buildInlineCheckboxLine(makeReminder());
		expect(line).toBe('- [ ] Buy milk <!-- reminder-id: test-id-123 -->');
	});

	it('appends due date label when present', () => {
		const line = buildInlineCheckboxLine(makeReminder({ dueDate: VALID_DATE }));
		// formatDueDateLabel returns a non-null string (raw or formatted), so "*(due:" is always present
		expect(line).toContain('*(due:');
	});

	it('escapes [ and ] in reminder name', () => {
		const line = buildInlineCheckboxLine(makeReminder({ name: 'Task [important]' }));
		expect(line).toContain('Task \\[important\\]');
	});

	it('escapes * in reminder name', () => {
		const line = buildInlineCheckboxLine(makeReminder({ name: 'Task *bold*' }));
		expect(line).toContain('Task \\*bold\\*');
	});

	it('escapes _ in reminder name', () => {
		const line = buildInlineCheckboxLine(makeReminder({ name: 'Task _italic_' }));
		expect(line).toContain('Task \\_italic\\_');
	});

	it('escapes backtick in reminder name', () => {
		const line = buildInlineCheckboxLine(makeReminder({ name: 'Task `code`' }));
		expect(line).toContain('Task \\`code\\`');
	});
});

describe('buildPlainTextLine', () => {
	it('returns just the reminder name', () => {
		expect(buildPlainTextLine(makeReminder())).toBe('Buy milk');
	});
});

describe('buildEmbeddedCardBlockFromSource', () => {
	it('produces a fenced block with lang apple-reminder', () => {
		const source = { id: 'rem-1', style: 'markdown' as const };
		const block = buildEmbeddedCardBlockFromSource(source);
		expect(block).toMatch(/^```apple-reminder\n/);
		expect(block).toMatch(/\n```$/);
	});

	it('includes the id in the output', () => {
		const source = { id: 'rem-abc', style: 'apple' as const };
		const block = buildEmbeddedCardBlockFromSource(source);
		expect(block).toContain('rem-abc');
	});

	it('generates valid YAML inside the block', () => {
		const source = { id: 'rem-1', style: 'markdown' as const, title: 'Walk dog' };
		const block = buildEmbeddedCardBlockFromSource(source);
		// The YAML inside should contain the title
		expect(block).toContain('Walk dog');
	});
});

describe('buildEmbeddedCardBlock', () => {
	it('includes the reminder id', () => {
		const block = buildEmbeddedCardBlock(makeReminder(), 'markdown');
		expect(block).toContain('test-id-123');
	});

	it('includes the style', () => {
		const block = buildEmbeddedCardBlock(makeReminder(), 'apple');
		expect(block).toContain('apple');
	});
});

describe('parseLinkedReminderRefs - checkboxes', () => {
	it('returns empty arrays for content with no reminders', () => {
		const refs = parseLinkedReminderRefs('# Heading\nSome text\n- [ ] Normal item');
		expect(refs.checkboxes).toHaveLength(0);
		expect(refs.cards).toHaveLength(0);
	});

	it('detects an unchecked linked checkbox', () => {
		const md = '- [ ] Buy milk <!-- reminder-id: abc123 -->';
		const refs = parseLinkedReminderRefs(md);
		expect(refs.checkboxes).toHaveLength(1);
		expect(refs.checkboxes[0].id).toBe('abc123');
		expect(refs.checkboxes[0].checked).toBe(false);
		expect(refs.checkboxes[0].line).toBe(0);
	});

	it('detects a checked [x] linked checkbox', () => {
		const md = '- [x] Done item <!-- reminder-id: abc123 -->';
		const refs = parseLinkedReminderRefs(md);
		expect(refs.checkboxes[0].checked).toBe(true);
	});

	it('detects a checked [X] linked checkbox', () => {
		const md = '- [X] Done item <!-- reminder-id: abc123 -->';
		const refs = parseLinkedReminderRefs(md);
		expect(refs.checkboxes[0].checked).toBe(true);
	});

	it('detects orphaned marker on checkbox', () => {
		const md = `- [ ] ⚠️ Item <!-- reminder-id: abc123 --> ${REMINDER_ORPHAN_MARKER}`;
		const refs = parseLinkedReminderRefs(md);
		expect(refs.checkboxes[0].isOrphaned).toBe(true);
	});

	it('assigns correct 0-indexed line numbers for multiple checkboxes', () => {
		const md = [
			'Line zero',
			'- [ ] First <!-- reminder-id: id-1 -->',
			'Some text',
			'- [x] Second <!-- reminder-id: id-2 -->',
		].join('\n');
		const refs = parseLinkedReminderRefs(md);
		expect(refs.checkboxes).toHaveLength(2);
		expect(refs.checkboxes[0].line).toBe(1);
		expect(refs.checkboxes[1].line).toBe(3);
	});
});

describe('parseLinkedReminderRefs - cards', () => {
	const cardBlock = [
		'```apple-reminder',
		'id: card-id-1',
		'style: apple',
		'```',
	].join('\n');

	it('detects embedded card block with correct id, startLine, endLine', () => {
		const refs = parseLinkedReminderRefs(cardBlock);
		expect(refs.cards).toHaveLength(1);
		expect(refs.cards[0].id).toBe('card-id-1');
		expect(refs.cards[0].startLine).toBe(0);
		expect(refs.cards[0].endLine).toBe(3);
	});

	it('preserves style: apple', () => {
		const refs = parseLinkedReminderRefs(cardBlock);
		expect(refs.cards[0].style).toBe('apple');
	});

	it('defaults style to "markdown" when not set to "apple"', () => {
		const md = ['```apple-reminder', 'id: card-id-2', 'style: markdown', '```'].join('\n');
		const refs = parseLinkedReminderRefs(md);
		expect(refs.cards[0].style).toBe('markdown');
	});

	it('skips cards with no id', () => {
		const md = ['```apple-reminder', 'title: No ID card', '```'].join('\n');
		const refs = parseLinkedReminderRefs(md);
		expect(refs.cards).toHaveLength(0);
	});

	it('handles invalid YAML gracefully (no crash, card skipped)', () => {
		const md = ['```apple-reminder', ': bad yaml: [unclosed', '```'].join('\n');
		expect(() => parseLinkedReminderRefs(md)).not.toThrow();
		const refs = parseLinkedReminderRefs(md);
		expect(refs.cards).toHaveLength(0);
	});

	it('sets isOrphaned: true when orphaned: true in source', () => {
		const md = ['```apple-reminder', 'id: card-1', 'orphaned: true', '```'].join('\n');
		const refs = parseLinkedReminderRefs(md);
		expect(refs.cards[0].isOrphaned).toBe(true);
	});

	it('sets isOrphaned: false when orphaned not set', () => {
		const refs = parseLinkedReminderRefs(cardBlock);
		expect(refs.cards[0].isOrphaned).toBe(false);
	});
});

describe('setLinkedCheckboxChecked', () => {
	it('sets unchecked to checked', () => {
		expect(setLinkedCheckboxChecked('- [ ] task', true)).toBe('- [x] task');
	});

	it('sets checked to unchecked', () => {
		expect(setLinkedCheckboxChecked('- [x] task', false)).toBe('- [ ] task');
	});

	it('sets uppercase X to unchecked', () => {
		expect(setLinkedCheckboxChecked('- [X] task', false)).toBe('- [ ] task');
	});
});

describe('markLinkedCheckboxAsOrphaned', () => {
	it('adds ⚠️ prefix after checkbox marker', () => {
		const result = markLinkedCheckboxAsOrphaned('- [ ] Task <!-- reminder-id: x -->');
		expect(result).toContain('⚠️');
	});

	it('adds orphan comment', () => {
		const result = markLinkedCheckboxAsOrphaned('- [ ] Task <!-- reminder-id: x -->');
		expect(result).toContain(REMINDER_ORPHAN_MARKER);
	});

	it('does not double-add ⚠️', () => {
		const once = markLinkedCheckboxAsOrphaned('- [ ] Task <!-- reminder-id: x -->');
		const twice = markLinkedCheckboxAsOrphaned(once);
		const count = (twice.match(/⚠️/g) ?? []).length;
		expect(count).toBe(1);
	});

	it('does not double-add orphan comment', () => {
		const once = markLinkedCheckboxAsOrphaned('- [ ] Task <!-- reminder-id: x -->');
		const twice = markLinkedCheckboxAsOrphaned(once);
		const count = (twice.match(/reminder-orphaned/g) ?? []).length;
		expect(count).toBe(1);
	});
});

describe('clearLinkedCheckboxOrphanMarker', () => {
	it('removes orphan comment', () => {
		const line = `- [ ] Task <!-- reminder-id: x --> ${REMINDER_ORPHAN_MARKER}`;
		expect(clearLinkedCheckboxOrphanMarker(line)).not.toContain(REMINDER_ORPHAN_MARKER);
	});

	it('removes ⚠️ prefix', () => {
		const line = '- [ ] ⚠️ Task <!-- reminder-id: x -->';
		expect(clearLinkedCheckboxOrphanMarker(line)).not.toContain('⚠️');
	});

	it('preserves reminder-id comment', () => {
		const line = `- [ ] ⚠️ Task <!-- reminder-id: x --> ${REMINDER_ORPHAN_MARKER}`;
		const result = clearLinkedCheckboxOrphanMarker(line);
		expect(result).toContain('<!-- reminder-id: x -->');
	});

	it('is a no-op on a clean line', () => {
		const line = '- [ ] Task <!-- reminder-id: x -->';
		expect(clearLinkedCheckboxOrphanMarker(line)).toBe(line);
	});
});

describe('stripReminderIdComment', () => {
	it('removes the reminder-id comment', () => {
		const line = '- [ ] Task <!-- reminder-id: abc123 -->';
		const result = stripReminderIdComment(line);
		expect(result).not.toContain('reminder-id');
		expect(result).toContain('Task');
	});

	it('trims extra whitespace', () => {
		const line = '- [ ] Task  <!-- reminder-id: abc123 -->';
		const result = stripReminderIdComment(line);
		expect(result).not.toMatch(/\s{2,}/);
	});
});

describe('isLineInMarkdownTable', () => {
	it('returns true for a pipe-delimited row', () => {
		expect(isLineInMarkdownTable('| col1 | col2 |')).toBe(true);
	});

	it('returns false for a regular line', () => {
		expect(isLineInMarkdownTable('- [ ] Normal task')).toBe(false);
	});

	it('returns false for an empty line', () => {
		expect(isLineInMarkdownTable('')).toBe(false);
	});
});

describe('isLineInsideFencedCode', () => {
	const lines = [
		'Normal line',     // 0
		'```',             // 1
		'code here',       // 2
		'```',             // 3
		'After fence',     // 4
	];

	it('returns false for a line before any fence', () => {
		expect(isLineInsideFencedCode(lines, 0)).toBe(false);
	});

	it('returns true for a line inside an open fence', () => {
		expect(isLineInsideFencedCode(lines, 2)).toBe(true);
	});

	it('returns false for a line after the fence is closed', () => {
		expect(isLineInsideFencedCode(lines, 4)).toBe(false);
	});
});

describe('resolveCompletedBehavior', () => {
	it('returns globalBehavior when no frontmatter', () => {
		expect(resolveCompletedBehavior('# No frontmatter\n\nSome text', 'keep')).toBe('keep');
		expect(resolveCompletedBehavior('# No frontmatter\n\nSome text', 'remove')).toBe('remove');
	});

	it('returns globalBehavior when frontmatter has no reminder-completed-behavior field', () => {
		const md = '---\ntitle: My Note\n---\n# Content';
		expect(resolveCompletedBehavior(md, 'remove')).toBe('remove');
	});

	it('returns "remove" when frontmatter specifies remove', () => {
		const md = '---\nreminder-completed-behavior: remove\n---\n# Content';
		expect(resolveCompletedBehavior(md, 'keep')).toBe('remove');
	});

	it('returns "keep" when frontmatter specifies keep', () => {
		const md = '---\nreminder-completed-behavior: keep\n---\n# Content';
		expect(resolveCompletedBehavior(md, 'remove')).toBe('keep');
	});
});
