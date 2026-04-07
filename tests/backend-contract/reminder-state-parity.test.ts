import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
	fromBackendReminderState,
	parseNativeCliReminderRecord,
	parseReminderLinkState,
} from '../../src/data/reminder-link-state';

const _dir = dirname(fileURLToPath(import.meta.url));

type FixturePair = { native: unknown; applescript: unknown };

function loadPair(name: string): FixturePair {
	const p = join(_dir, '../fixtures/backend-contract', `${name}.json`);
	return JSON.parse(readFileSync(p, 'utf8')) as FixturePair;
}

function nativePipelineToLinkState(raw: unknown) {
	return fromBackendReminderState(parseNativeCliReminderRecord(raw));
}

describe('backend contract: native CLI vs AppleScript-shaped reminder state', () => {
	const parityCases = ['minimal', 'full', 'missing-value-fields', 'priority-string'] as const;
	for (const name of parityCases) {
		it(`fixture "${name}" yields identical ReminderLinkState`, () => {
			const { native, applescript } = loadPair(name);
			expect(nativePipelineToLinkState(native)).toEqual(parseReminderLinkState(applescript));
		});
	}

	it('fixture "missing" yields null on both pipelines', () => {
		const { native, applescript } = loadPair('missing');
		expect(nativePipelineToLinkState(native)).toBeNull();
		expect(parseReminderLinkState(applescript)).toBeNull();
		expect(nativePipelineToLinkState(native)).toEqual(parseReminderLinkState(applescript));
	});
});
