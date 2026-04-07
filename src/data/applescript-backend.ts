import { executor } from './apple-integration';
import type { RemindersBackend } from './reminders-backend';
import { CACHE_VERSION, type RemindersCacheSnapshot } from './file-cache-store';
import type { ListModel, ReminderModel, SmartListCounts } from '../models/shared.models';
import type { AppleRemindersPluginSettings } from '../models/settings.types';
import { Logger } from './logger';
import { PerfTracer, type PerfStatus } from './perf-tracer';
import { RemindersPermissionError, isRemindersPermissionError } from './errors';

const CTX = 'AppleScriptBackend';

export class AppleScriptBackend implements RemindersBackend {
	private settings: AppleRemindersPluginSettings;
	private cacheSnapshot: RemindersCacheSnapshot | null = null;
	private cachedSmartCounts: SmartListCounts | null = null;
	private hasSmartCountsFromListsScript = false;

	constructor(settings: AppleRemindersPluginSettings, cacheSnapshot: RemindersCacheSnapshot | null) {
		this.settings = settings;
		this.cacheSnapshot = cacheSnapshot;
	}

	setSettings(settings: AppleRemindersPluginSettings): void {
		this.settings = settings;
	}

	setCacheSnapshot(snapshot: RemindersCacheSnapshot | null) {
		this.cacheSnapshot = snapshot;
	}

	private wrapPermissionError(error: unknown): never {
		if (isRemindersPermissionError(error)) {
			throw new RemindersPermissionError(
				'No permission to access Reminders. Check macOS Settings → Privacy & Security → Automation and allow Obsidian to control Reminders.',
			);
		}
		throw error;
	}

	async getAllLists(): Promise<ListModel[]> {
		Logger.info(CTX, 'Fetching list properties', { text: 'Loading lists…' });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'getAllLists',
			category: 'appleScript',
		});
		let status: PerfStatus = 'ok';

		try {
			const cacheMode = this.settings.cacheMode ?? 'off';
			if ((cacheMode === 'lists' || cacheMode === 'full') && this.cacheSnapshot?.lists?.length) {
				interaction.addMeta({
					listCount: this.cacheSnapshot.lists.length,
					source: 'cache',
				});
				return this.cacheSnapshot.lists;
			}

			Logger.debug(CTX, 'Invoking executor', { operation: 'getAllLists' });
			const result = await interaction.step('AppleScript executor', 'appleScript', () =>
				executor(
					`tell application "Reminders" to return properties of lists`,
					null,
					{ operation: 'getAllLists' },
				),
			);
			const lists = Array.isArray(result) ? (result as ListModel[]) : [];

			const shouldCache = cacheMode === 'lists' || cacheMode === 'full';
			if (shouldCache) {
				const existingRemindersByListName = this.cacheSnapshot?.remindersByListName ?? {};
				this.cacheSnapshot = {
					version: CACHE_VERSION,
					generatedAt: Date.now(),
					lists,
					remindersByListName: existingRemindersByListName,
				};
			}

			interaction.addMeta({ listCount: lists.length, source: shouldCache ? 'fresh+cache' : 'direct-script' });
			return lists;
		} catch (error) {
			status = 'error';
			return this.wrapPermissionError(error);
		} finally {
			interaction.end(status);
		}
	}

	async getListsWithCountsAndSmart(): Promise<{
		lists: ListModel[];
		listCounts: Record<string, number>;
		smart: SmartListCounts;
	}> {
		Logger.info(CTX, 'Fetching lists, per-list counts, and smart counts', { text: 'Loading lists…' });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'getListsWithCountsAndSmart',
			category: 'appleScript',
		});
		let status: PerfStatus = 'ok';

		try {
			Logger.debug(CTX, 'Invoking executor', { operation: 'getListsWithCountsAndSmart' });
			const raw = await interaction.step('AppleScript executor', 'appleScript', () =>
				executor(
					`tell application "Reminders"
                    set todayStart to current date
                    set time of todayStart to 0
                    set todayEnd to todayStart + (1 * days)

                    set listOutput to {}
                    set countsOutput to {}

                    set allCount to 0
                    set completedCount to 0
                    set scheduledCount to 0
                    set flaggedCount to 0
                    set todayCount to 0

                    repeat with l in lists
                        set n to name of l
                        set c to count of (reminders of l whose completed is false)
                        set end of listOutput to (properties of l)
                        set end of countsOutput to {|name|:n, |count|:c}
                    end repeat

                    try
                        set allCount to count of (every reminder whose completed is false)
                    end try

                    try
                        set completedCount to count of (every reminder whose completed is true)
                    end try

                    try
                        set scheduledCount to count of (every reminder whose completed is false and due date is not missing value)
                    end try

                    try
                        set flaggedCount to count of (every reminder whose completed is false and flagged is true)
                    end try

                    try
                        set todayCount to count of (every reminder whose completed is false and due date is not missing value and due date ≥ todayStart and due date < todayEnd)
                    end try

                    return {|lists|:listOutput, |listCounts|:countsOutput, |smart|:{todayCount, scheduledCount, allCount, flaggedCount, completedCount}}
				end tell`,
					null,
					{ operation: 'getListsWithCountsAndSmart' },
				),
			);

			const lists: ListModel[] = [];
			const listCounts: Record<string, number> = {};
			let smart: SmartListCounts = {
				today: 0,
				scheduled: 0,
				all: 0,
				flagged: 0,
				completed: 0,
			};

			await interaction.step('parse combined payload', 'data', () => {
				if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
					const obj = raw as any;
					if (Array.isArray(obj.lists)) {
						lists.push(...(obj.lists as ListModel[]));
					}
					if (Array.isArray(obj.listCounts)) {
						for (const item of obj.listCounts as any[]) {
							if (item && typeof item === 'object' && 'name' in item) {
								listCounts[item.name] = item.count ?? 0;
							}
						}
					}
					if (Array.isArray(obj.smart) || typeof obj.smart === 'object') {
						smart = this.parseSmartListCounts(obj.smart);
					}
				}
				return;
			});

			interaction.addMeta({
				listCount: lists.length,
				listCountsCount: Object.keys(listCounts).length,
				today: smart.today,
				all: smart.all,
			});

			const cacheMode = this.settings.cacheMode ?? 'off';
			const shouldCache = cacheMode === 'lists' || cacheMode === 'full';
			if (shouldCache) {
				const existingRemindersByListName = this.cacheSnapshot?.remindersByListName ?? {};
				this.cacheSnapshot = {
					version: CACHE_VERSION,
					generatedAt: Date.now(),
					lists,
					remindersByListName: existingRemindersByListName,
				};
			}

			this.cachedSmartCounts = smart;
			this.hasSmartCountsFromListsScript = true;

			return { lists, listCounts, smart };
		} catch (error) {
			status = 'error';
			return this.wrapPermissionError(error);
		} finally {
			interaction.end(status);
		}
	}

	async getListCounts(): Promise<Record<string, number>> {
		Logger.info(CTX, 'Fetching per-list counts', { text: 'Counting…' });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'getListCounts',
			category: 'appleScript',
		});
		let status: PerfStatus = 'ok';

		try {
			Logger.debug(CTX, 'Invoking executor', { operation: 'getListCounts' });
			const raw = await interaction.step('AppleScript executor', 'appleScript', () =>
				executor(
					`tell application "Reminders"
                    set output to {}
                    repeat with l in lists
                        set n to name of l
                        set c to count of (reminders of l whose completed is false)
                        set end of output to {|name|:n, |count|:c}
                    end repeat
                    return output
				end tell`,
					null,
					{ operation: 'getListCounts' },
				),
			);

			const counts: Record<string, number> = {};
			await interaction.step('parse list counts', 'data', () => {
				if (Array.isArray(raw)) {
					for (const item of raw) {
						if (item && typeof item === 'object' && 'name' in item) {
							counts[(item as any).name] = (item as any).count ?? 0;
						}
					}
				} else if (typeof raw === 'string') {
					const text = raw as string;
					const re = /\{\|name\|\s*:\s*"([^"]+)"\s*,\s*\|count\|\s*:\s*(\d+)\s*\}/g;
					let match: RegExpExecArray | null;
					while ((match = re.exec(text)) !== null) {
						const name = match[1];
						const value = parseInt(match[2], 10);
						if (!Number.isNaN(value)) {
							counts[name] = value;
						}
					}
				}
				return;
			});

			const listCount = Object.keys(counts).length;
			interaction.addMeta({ listCount });

			if (this.settings.debugMode) {
				const sample = Object.entries(counts).slice(0, 3).map(([name, c]) => `${name}:${c}`).join(', ');
				Logger.debug(CTX, 'Parsed list counts', { listCount, sample });
			}

			const cacheMode = this.settings.cacheMode ?? 'off';
			if ((cacheMode === 'lists' || cacheMode === 'full') && this.cacheSnapshot?.lists?.length) {
				this.cacheSnapshot = {
					...this.cacheSnapshot,
					lists: this.cacheSnapshot.lists.map((list) => ({
						...list,
						reminderCount: counts[list.name] ?? list.reminderCount,
					})),
				};
			}

			return counts;
		} catch (error) {
			status = 'error';
			Logger.error(CTX, 'getListCounts failed', error);
			return {};
		} finally {
			interaction.end(status);
		}
	}

	private parseSmartListCounts(raw: unknown): SmartListCounts {
		if (Array.isArray(raw) && raw.length === 5) {
			return {
				today: raw[0] as number,
				scheduled: raw[1] as number,
				all: raw[2] as number,
				flagged: raw[3] as number,
				completed: raw[4] as number,
			};
		}

		if (raw && typeof raw === 'object') {
			const obj = raw as Record<string, number>;
			return {
				today: obj.todayCount ?? 0,
				scheduled: obj.scheduledCount ?? 0,
				all: obj.allCount ?? 0,
				flagged: obj.flaggedCount ?? 0,
				completed: obj.completedCount ?? 0,
			};
		}

		return {
			today: 0,
			scheduled: 0,
			all: 0,
			flagged: 0,
			completed: 0,
		};
	}

	async getSmartListCounts(): Promise<SmartListCounts> {
		Logger.info(CTX, 'Fetching smart list counts', { text: 'Smart counts…' });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'getSmartListCounts',
			category: 'appleScript',
		});
		let status: PerfStatus = 'ok';

		try {
			if (this.hasSmartCountsFromListsScript && this.cachedSmartCounts) {
				interaction.addMeta({ source: 'cache' });
				return this.cachedSmartCounts;
			}

			Logger.debug(CTX, 'Invoking executor', { operation: 'getSmartListCounts' });
			const raw = await interaction.step('AppleScript executor', 'appleScript', () =>
				executor(
					`tell application "Reminders"
                    set todayStart to current date
                    set time of todayStart to 0
                    set todayEnd to todayStart + (1 * days)

                    set allCount to 0
                    set completedCount to 0
                    set scheduledCount to 0
                    set flaggedCount to 0
                    set todayCount to 0

                    try
                        set allCount to count of (every reminder whose completed is false)
                    end try

                    try
                        set completedCount to count of (every reminder whose completed is true)
                    end try

                    try
                        set scheduledCount to count of (every reminder whose completed is false and due date is not missing value)
                    end try

                    try
                        set flaggedCount to count of (every reminder whose completed is false and flagged is true)
                    end try

                    try
                        set todayCount to count of (every reminder whose completed is false and due date is not missing value and due date ≥ todayStart and due date < todayEnd)
                    end try

                    return {todayCount, scheduledCount, allCount, flaggedCount, completedCount}
				end tell`,
					null,
					{ operation: 'getSmartListCounts' },
				),
			);

			const result = await interaction.step('build SmartListCounts', 'data', () => this.parseSmartListCounts(raw));

			interaction.addMeta({
				today: result.today,
				scheduled: result.scheduled,
				all: result.all,
				flagged: result.flagged,
				completed: result.completed,
				source: 'direct-script',
			});
			return result;
		} catch (error) {
			status = 'error';
			Logger.error(CTX, 'getSmartListCounts failed', error);
			return { today: 0, scheduled: 0, all: 0, flagged: 0, completed: 0 };
		} finally {
			interaction.end(status);
		}
	}

	async getReminders(listName: string): Promise<ReminderModel[]> {
		Logger.info(CTX, `Fetching reminders: "${listName}"`, { text: `Loading ${listName}…` });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'getReminders',
			category: 'appleScript',
			meta: { listName },
		});
		let status: PerfStatus = 'ok';

		try {
			const cacheMode = this.settings.cacheMode ?? 'off';
			if (cacheMode === 'full' && this.cacheSnapshot?.remindersByListName?.[listName]) {
				const cached = this.cacheSnapshot.remindersByListName[listName];
				interaction.addMeta({
					reminderCount: cached.length,
					source: 'cache',
				});
				return cached;
			}

			Logger.debug(CTX, 'Invoking executor', { operation: 'getReminders', listName });
			const raw = await interaction.step('AppleScript executor', 'appleScript', () =>
				executor(
					`tell application "Reminders"
                    set targetList to list list_name
                    tell targetList
                        return properties of reminders whose completed is false
                    end tell
				end tell`,
					{ list_name: listName },
					{ operation: 'getReminders' },
				),
			);

			if (!Array.isArray(raw)) {
				interaction.addMeta({ reminderCount: 0 });
				return [];
			}

			const reminders = raw as ReminderModel[];

			if (cacheMode === 'full') {
				const lists = this.cacheSnapshot?.lists ?? [];
				const existing = this.cacheSnapshot?.remindersByListName ?? {};
				this.cacheSnapshot = {
					version: CACHE_VERSION,
					generatedAt: Date.now(),
					lists,
					remindersByListName: {
						...existing,
						[listName]: reminders,
					},
				};
			}

			interaction.addMeta({
				reminderCount: reminders.length,
				source: cacheMode === 'full' ? 'fresh+cache' : 'direct-script',
			});
			return reminders;
		} catch (error) {
			status = 'error';
			return this.wrapPermissionError(error);
		} finally {
			interaction.end(status);
		}
	}

	async toggleReminderDoneStatus(listName: string, reminderName: string): Promise<ReminderModel> {
		Logger.info(CTX, `Toggling "${reminderName}"`, { text: `Toggling…` });
		const interaction = PerfTracer.startInteraction({
			context: CTX,
			name: 'toggleReminderDoneStatus',
			category: 'appleScript',
			meta: { listName, reminderName },
		});
		let status: PerfStatus = 'ok';

		try {
			Logger.debug(CTX, 'Invoking executor', { operation: 'toggleReminderDoneStatus', listName, reminderName });
			const ret = await interaction.step('AppleScript executor', 'appleScript', async () => {
				const result = await executor(
					`tell application "Reminders"
                    set targetList to list list_name
                    tell targetList
                        set rem to reminder reminder_name
                        set completed in rem to not completed in rem
                        return properties of rem
                    end tell
				end tell`,
					{ list_name: listName, reminder_name: reminderName },
					{ operation: 'toggleReminderDoneStatus' },
				) as ReminderModel;
				return result;
			});

			interaction.addMeta({ completed: ret.completed });
			Logger.info(CTX, `Done`, { text: 'Done', disappearIn: 2000 });
			return ret;
		} catch (error) {
			status = 'error';
			return this.wrapPermissionError(error);
		} finally {
			interaction.end(status);
		}
	}
}

