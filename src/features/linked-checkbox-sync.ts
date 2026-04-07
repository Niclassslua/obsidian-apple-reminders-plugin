import { Editor } from 'obsidian';
import { RemindersDataService } from '../data/reminders-data.service';
import type { ReminderLinkState } from '../data/reminders-data.service';
import { Logger } from '../data/logger';
import { PerfTracer, type PerfStatus } from '../data/perf-tracer';
import {
	buildEmbeddedCardBlockFromSource,
	clearLinkedCheckboxOrphanMarker,
	markLinkedCheckboxAsOrphaned,
	parseLinkedReminderRefs,
	resolveCompletedBehavior,
	setLinkedCheckboxChecked,
	type LinkedReminderCard,
	type LinkedReminderCheckbox,
	type LinkedReminderRefs,
	type ReminderCardSource,
} from './reminder-markdown';

const CTX = 'LinkedCheckboxSync';
const REMOVE_MARKER = '__AR_REMOVE__';

export function getCheckboxStateMap(content: string): Map<string, boolean> {
	const refs = parseLinkedReminderRefs(content);
	return new Map(refs.checkboxes.map((item) => [item.id, item.checked]));
}

export function computeChangedCheckboxes(
	refs: LinkedReminderRefs,
	previousState: Map<string, boolean>,
	nextState: Map<string, boolean>,
): LinkedReminderCheckbox[] {
	return refs.checkboxes.filter((item) => {
		if (!previousState.has(item.id)) return false;
		return previousState.get(item.id) !== item.checked;
	});
}

export interface ApplyRefreshOptions {
	shouldPull: boolean;
	behavior: 'keep' | 'remove';
	mergeStateIntoCardSource: (source: ReminderCardSource, state: ReminderLinkState | null) => ReminderCardSource;
}

export function applyRefreshToContent(
	original: string,
	refs: LinkedReminderRefs,
	states: Record<string, ReminderLinkState | null>,
	options: ApplyRefreshOptions,
): string {
	const { shouldPull, behavior, mergeStateIntoCardSource } = options;
	const lines = original.split('\n');

	for (const checkbox of refs.checkboxes) {
		const state = states[checkbox.id] ?? null;
		if (!state) {
			lines[checkbox.line] = markLinkedCheckboxAsOrphaned(lines[checkbox.line]);
			continue;
		}
		let nextLine = clearLinkedCheckboxOrphanMarker(lines[checkbox.line]);
		if (shouldPull && checkbox.checked !== state.completed) {
			nextLine = setLinkedCheckboxChecked(nextLine, state.completed);
		}
		if (behavior === 'remove' && state.completed) {
			lines[checkbox.line] = REMOVE_MARKER;
			continue;
		}
		lines[checkbox.line] = nextLine;
	}

	const cardsDescending = [...refs.cards].sort((a, b) => b.startLine - a.startLine);
	for (const card of cardsDescending) {
		const state = states[card.id] ?? null;
		if (!state) {
			const orphanedSource = mergeStateIntoCardSource(card.source, null);
			const block = buildEmbeddedCardBlockFromSource(orphanedSource).split('\n');
			lines.splice(card.startLine, card.endLine - card.startLine + 1, ...block);
			continue;
		}
		if (behavior === 'remove' && state.completed) {
			lines.splice(card.startLine, card.endLine - card.startLine + 1);
			continue;
		}
		if (shouldPull) {
			const mergedSource = mergeStateIntoCardSource(card.source, state);
			const block = buildEmbeddedCardBlockFromSource(mergedSource).split('\n');
			lines.splice(card.startLine, card.endLine - card.startLine + 1, ...block);
		}
	}

	return lines.filter((line) => line !== REMOVE_MARKER).join('\n');
}

export interface PushCheckboxChangesOptions {
	allowsPush: boolean;
	onAfterPush?: (verifiedCount: number) => void;
}

export async function pushCheckboxChanges(
	changed: LinkedReminderCheckbox[],
	options: PushCheckboxChangesOptions,
): Promise<number> {
	if (!options.allowsPush || changed.length === 0) return 0;
	let verifiedPushCount = 0;
	for (const item of changed) {
		try {
			const pushed = await RemindersDataService.setReminderCompletedById(item.id, item.checked);
			if (pushed) verifiedPushCount += 1;
		} catch (error) {
			Logger.error(CTX, `Failed to push checkbox change for reminder ${item.id}`, error);
		}
	}
	options.onAfterPush?.(verifiedPushCount);
	return verifiedPushCount;
}

export { resolveCompletedBehavior };
