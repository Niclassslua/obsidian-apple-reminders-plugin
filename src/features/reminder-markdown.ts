import { moment } from 'obsidian';
import { parse, stringify } from 'yaml';
import { APPLE_DATE_FORMAT } from '../data/constants';
import type { DragReminder } from './drag-drop-payload';

export const REMINDER_CODE_BLOCK_LANG = 'apple-reminder';
export const REMINDER_ID_COMMENT_PATTERN = /<!--\s*reminder-id:\s*([^>\s]+)\s*-->/i;
export const REMINDER_ORPHAN_MARKER = '<!-- reminder-orphaned -->';

export type InsertDropFormat = 'inline_checkbox' | 'embedded_card' | 'plain_text';
export type ReminderCardStyle = 'markdown' | 'apple';
export type CompletedReminderBehavior = 'keep' | 'remove';

export type ReminderCardDisplayMode = 'card' | 'banner';

export interface ReminderCardSource {
	id: string;
	style?: ReminderCardStyle;
	displayMode?: ReminderCardDisplayMode;
	title?: string;
	listName?: string;
	dueDate?: string;
	priority?: number;
	notes?: string;
	orphaned?: boolean;
}

export interface LinkedReminderCheckbox {
	id: string;
	line: number;
	checked: boolean;
	lineText: string;
	isOrphaned: boolean;
}

export interface LinkedReminderCard {
	id: string;
	startLine: number;
	endLine: number;
	style: ReminderCardStyle;
	source: ReminderCardSource;
	isOrphaned: boolean;
}

export interface LinkedReminderRefs {
	checkboxes: LinkedReminderCheckbox[];
	cards: LinkedReminderCard[];
}

export function formatDueDateLabel(value?: string): string | null {
	if (!value || value === 'missing value') return null;
	const parsed = moment(value, APPLE_DATE_FORMAT);
	if (!parsed.isValid()) return value;
	return parsed.format('MMMM D');
}

function escapeInlineMarkdown(value: string): string {
	return value.replace(/([*_`[\]])/g, '\\$1');
}

export function buildInlineCheckboxLine(reminder: DragReminder): string {
	const due = formatDueDateLabel(reminder.dueDate);
	const dueText = due ? ` *(due: ${due})*` : '';
	return `- [ ] ${escapeInlineMarkdown(reminder.name)}${dueText} <!-- reminder-id: ${reminder.id} -->`;
}

export function buildEmbeddedCardBlock(reminder: DragReminder, style: ReminderCardStyle): string {
	const source: ReminderCardSource = {
		id: reminder.id,
		style,
		title: reminder.name,
		listName: reminder.listName,
		dueDate: reminder.dueDate,
		priority: reminder.priority,
		notes: reminder.body,
	};
	return buildEmbeddedCardBlockFromSource(source);
}

export function buildEmbeddedCardBlockFromSource(source: ReminderCardSource): string {
	const yaml = stringify(source).trim();
	return `\`\`\`${REMINDER_CODE_BLOCK_LANG}\n${yaml}\n\`\`\``;
}

export function buildPlainTextLine(reminder: DragReminder): string {
	return reminder.name;
}

export function buildReminderInsertText(
	reminders: DragReminder[],
	format: InsertDropFormat,
	cardStyle: ReminderCardStyle,
): string {
	if (format === 'plain_text') {
		return reminders.map(buildPlainTextLine).join('\n');
	}
	if (format === 'embedded_card') {
		return reminders.map((reminder) => buildEmbeddedCardBlock(reminder, cardStyle)).join('\n\n');
	}
	return reminders.map(buildInlineCheckboxLine).join('\n');
}

export function parseLinkedReminderRefs(markdown: string): LinkedReminderRefs {
	const lines = markdown.split('\n');
	const checkboxes: LinkedReminderCheckbox[] = [];
	const cards: LinkedReminderCard[] = [];

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const idMatch = line.match(REMINDER_ID_COMMENT_PATTERN);
		if (idMatch) {
			const checked = /\[[xX]\]/.test(line);
			checkboxes.push({
				id: idMatch[1],
				line: i,
				checked,
				lineText: line,
				isOrphaned: line.includes(REMINDER_ORPHAN_MARKER),
			});
		}

		if (line.trim() !== `\`\`\`${REMINDER_CODE_BLOCK_LANG}`) continue;
		const start = i;
		const sourceLines: string[] = [];
		let end = i;
		for (let j = i + 1; j < lines.length; j++) {
			end = j;
			if (lines[j].trim() === '```') break;
			sourceLines.push(lines[j]);
		}
		i = end;
		const rawSource = sourceLines.join('\n');
		let parsed: ReminderCardSource | null = null;
		try {
			parsed = parse(rawSource) as ReminderCardSource;
		} catch {
			parsed = null;
		}
		if (!parsed?.id) continue;
		const style = parsed.style === 'apple' ? 'apple' : 'markdown';
		cards.push({
			id: parsed.id,
			startLine: start,
			endLine: end,
			style,
			source: parsed,
			isOrphaned: Boolean((parsed as any).orphaned),
		});
	}

	return { checkboxes, cards };
}

export function setLinkedCheckboxChecked(line: string, checked: boolean): string {
	return line.replace(/\[(?: |x|X)\]/, checked ? '[x]' : '[ ]');
}

export function markLinkedCheckboxAsOrphaned(line: string): string {
	let next = line;
	if (!/\[[ xX]\]\s+⚠️\s+/.test(next)) {
		next = next.replace(/^(\s*[-*]\s+\[[ xX]\]\s+)/, '$1⚠️ ');
	}
	if (!next.includes(REMINDER_ORPHAN_MARKER)) {
		next = `${next} ${REMINDER_ORPHAN_MARKER}`.trimEnd();
	}
	return next;
}

export function clearLinkedCheckboxOrphanMarker(line: string): string {
	return line
		.replace(new RegExp(`\\s*${REMINDER_ORPHAN_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g'), '')
		.replace(/\[[ xX]\]\s+⚠️\s+/, (match) => match.replace('⚠️ ', ''))
		.trimEnd();
}

export function stripReminderIdComment(line: string): string {
	return clearLinkedCheckboxOrphanMarker(line)
		.replace(REMINDER_ID_COMMENT_PATTERN, '')
		.replace(/\s{2,}/g, ' ')
		.trimEnd();
}

export function toReminderCardSource(
	reminder: DragReminder,
	style: ReminderCardStyle,
	orphaned = false,
): ReminderCardSource {
	return {
		id: reminder.id,
		style,
		title: reminder.name,
		listName: reminder.listName,
		dueDate: reminder.dueDate,
		priority: reminder.priority,
		notes: reminder.body,
		orphaned,
	};
}

export function isLineInMarkdownTable(line: string): boolean {
	const trimmed = line.trim();
	if (!trimmed) return false;
	if (/^\|(.+)\|$/.test(trimmed)) return true;
	return /\|/.test(trimmed) && /\s{2,}/.test(trimmed);
}

export function isLineInsideFencedCode(lines: string[], lineIndex: number): boolean {
	let inFence = false;
	for (let i = 0; i <= lineIndex; i++) {
		if (/^\s*```/.test(lines[i])) {
			inFence = !inFence;
		}
	}
	return inFence;
}

export function resolveCompletedBehavior(
	markdown: string,
	globalBehavior: CompletedReminderBehavior,
): CompletedReminderBehavior {
	const frontmatterMatch = markdown.match(/^---\n([\s\S]*?)\n---/);
	if (!frontmatterMatch) return globalBehavior;
	const fieldMatch = frontmatterMatch[1].match(/^\s*reminder-completed-behavior:\s*(keep|remove)\s*$/mi);
	if (!fieldMatch) return globalBehavior;
	return fieldMatch[1] === 'remove' ? 'remove' : 'keep';
}
