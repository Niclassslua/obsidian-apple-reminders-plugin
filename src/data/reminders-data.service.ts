import { ListModel, ReminderModel, SmartListCounts } from '../models/shared.models';
import { DEFAULT_SETTINGS } from '../models/settings.types';
import type { AppleRemindersPluginSettings, BackendMode } from '../models/settings.types';
import { CACHE_VERSION, type RemindersCacheSnapshot } from './file-cache-store';
import { AppleScriptBackend } from './applescript-backend';
import { NativeCliBackend } from './native-backend';
import type { RemindersBackend } from './reminders-backend';
import { Logger } from './logger';
import { executor } from './apple-integration';
import { RemindersPermissionError, isRemindersPermissionError, normalizePermissionError } from './errors';
import { escapeAppleScriptString, normalizeAppleScriptResult, readAppleScriptRecordField } from './applescript-parser';
import { fetchListEmblems, normalizeEmblem } from './emblem-service';
import {
	getGlobalHelperPath,
	getPluginHelperPath,
	type HelperLocation,
	removeHelper as removeHelperFromDisk,
	resolveHelper as resolveHelperPath,
} from './helper-resolver';
import {
	fromBackendReminderState,
	parseReminderLinkState,
	type ReminderLinkState,
} from './reminder-link-state';

const CTX = 'DataService';

export type { HelperLocation } from './helper-resolver';

export interface HelperStatus {
	found: boolean;
	location: HelperLocation | null;
	path: string | null;
	executable: boolean;
	activeBackend: 'native' | 'applescript';
	lastError: string | null;
}

export type { ReminderLinkState } from './reminder-link-state';

// Re-export error types so callers that already import from this module continue to work.
export { RemindersPermissionError, isRemindersPermissionError } from './errors';

export type GetRemindersOptions = {
	/** When true, skip the full-cache snapshot for this list and re-fetch from the backend. */
	forceRefresh?: boolean;
};

export type GetReminderStatesByIdsOptions = {
	/** Skip TTL cache read (still writes fresh results to the cache after fetch). */
	bypassCache?: boolean;
};

/** Finds a list by exact name match. Exported for unit tests. */
export function findListMetaByNameInLists(
	lists: ListModel[] | undefined,
	name: string | null | undefined,
): ListModel | null {
	if (!name?.trim() || !lists?.length) return null;
	const n = name.trim();
	return lists.find((l) => l.name === n) ?? null;
}

/** Drops one list's reminder rows from a cache snapshot (used for force-refresh). Exported for tests. */
export function dropRemindersListFromSnapshot(
	snapshot: RemindersCacheSnapshot | null,
	listName: string,
): RemindersCacheSnapshot | null {
	if (!snapshot?.remindersByListName?.[listName]) return snapshot;
	const remindersByListName = { ...snapshot.remindersByListName };
	delete remindersByListName[listName];
	return { ...snapshot, remindersByListName };
}

/** Resolves when the plugin has finished attempting to load the cache from disk (so cache state is known before first data load). */
let resolveCacheHydration: () => void;
const cacheHydrationPromise = new Promise<void>((r) => {
	resolveCacheHydration = r;
});

export const RemindersDataService = (function () {
	let settings: AppleRemindersPluginSettings = DEFAULT_SETTINGS;
	let cacheSnapshot: RemindersCacheSnapshot | null = null;
	let backend: RemindersBackend = new AppleScriptBackend(settings, cacheSnapshot);
	let backendKind: 'native' | 'applescript' = 'applescript';
	let lastBackendMode: BackendMode = settings.backendMode ?? 'auto';
	let resolvedHelperPath: string | null = null;

	/** In-memory emblem cache TTL (5 min). List icons rarely change; avoids repeated slow AppleScript. */
	const EMBLEM_CACHE_TTL_MS = 5 * 60 * 1000;
	let emblemMapCache: Record<string, string> | null = null;
	let emblemCacheTime = 0;

	/** Short TTL cache for embedded cards / link sync; invalidated on completion mutations. */
	const REMINDER_STATE_CACHE_TTL_MS = 5000;
	const reminderStateCache = new Map<string, { value: ReminderLinkState | null; ts: number }>();
	const reminderStatesInFlight = new Map<string, Promise<Record<string, ReminderLinkState | null>>>();
	let reminderStateCacheWriteGen = 0;

	const invalidateReminderStateCacheForIds = (ids: string[]) => {
		reminderStateCacheWriteGen++;
		for (const id of ids) {
			reminderStateCache.delete(id.trim());
		}
	};

	const applyReminderStateCache = (
		uniqueIds: string[],
		out: Record<string, ReminderLinkState | null>,
		fetchGen: number,
	) => {
		if (fetchGen !== reminderStateCacheWriteGen) return;
		const t = Date.now();
		for (const id of uniqueIds) {
			reminderStateCache.set(id, { value: out[id] ?? null, ts: t });
		}
	};

	const pluginDir = __dirname;

	const syncAppleScriptBackendSnapshot = () => {
		if (backend instanceof AppleScriptBackend && cacheSnapshot) {
			backend.setCacheSnapshot(cacheSnapshot);
		}
	};

	const ensureBackend = () => {
		const mode: BackendMode = settings.backendMode ?? 'auto';
		const helper = resolveHelperPath(pluginDir);
		const helperAvailable = helper.executable;

		let desiredKind: 'native' | 'applescript';
		if (mode === 'applescript') {
			desiredKind = 'applescript';
		} else {
			desiredKind = helperAvailable ? 'native' : 'applescript';
		}

		const helperPathChanged = helper.path !== resolvedHelperPath;
		if (desiredKind === backendKind && mode === lastBackendMode && !helperPathChanged) {
			return;
		}

		lastBackendMode = mode;
		resolvedHelperPath = helper.path;

		if (desiredKind === 'native' && helper.path) {
			backend = new NativeCliBackend(helper.path);
			backend.setSettings?.(settings);
			backendKind = 'native';
			Logger.info(CTX, `Using NativeCliBackend (mode=${mode}, location=${helper.location}, path=${helper.path})`);
		} else {
			backend = new AppleScriptBackend(settings, cacheSnapshot);
			backendKind = 'applescript';
			if (mode === 'native' && !helperAvailable) {
				Logger.error(CTX, `Native backend selected but helper is unavailable. ${helper.error ?? ''} Falling back to AppleScript.`);
			} else if (mode === 'auto' && !helperAvailable) {
				Logger.info(CTX, `Using AppleScriptBackend (native helper not found).`);
			} else {
				Logger.info(CTX, `Using AppleScriptBackend (mode=${mode}).`);
			}
		}
	};

	/**
	 * Emblem map: in-memory TTL, then reminders cache (lists with emblem), then AppleScript.
	 * When forceFresh is true, skip both TTL and cache priming and always hit AppleScript so
	 * that changes in the Reminders app (new icons) are reflected even if the cache already
	 * contains older emblems.
	 */
	async function getEmblemMap(forceFresh = false): Promise<Record<string, string>> {
		const now = Date.now();
		if (!forceFresh && emblemMapCache !== null && now - emblemCacheTime < EMBLEM_CACHE_TTL_MS) {
			return emblemMapCache;
		}
		// Prime from reminders cache when lists have emblems (e.g. after restart with cache on).
		if (!forceFresh && cacheSnapshot?.lists?.length) {
			const fromCache: Record<string, string> = {};
			for (const list of cacheSnapshot.lists) {
				const emblem = list.emblem ? normalizeEmblem(list.emblem) : undefined;
				if (!emblem) continue;
				if (list.id) fromCache[list.id] = emblem;
				if (list.name) fromCache[list.name] = emblem;
			}
			if (Object.keys(fromCache).length > 0) {
				emblemMapCache = fromCache;
				emblemCacheTime = now;
				Logger.debug(CTX, 'Emblem map primed from reminders cache', { count: Object.keys(fromCache).length / 2 });
				return fromCache;
			}
		}
		try {
			const map = await fetchListEmblems();
			emblemMapCache = map;
			emblemCacheTime = now;
			return map;
		} catch (e) {
			Logger.debug(CTX, 'Could not fetch list emblems from AppleScript', e);
			return {};
		}
	}

	/** Merge emblem map into cache snapshot so next persist saves list icons. Call after lazy emblem load. */
	function mergeEmblemsIntoCache(emblemMap: Record<string, string>) {
		if (Object.keys(emblemMap).length === 0) return;
		const mode = settings.cacheMode ?? 'off';
		if (mode !== 'lists' && mode !== 'full') return;
		if (!cacheSnapshot?.lists?.length) return;
		cacheSnapshot = {
			...cacheSnapshot,
			lists: cacheSnapshot.lists.map((list) => {
				const emblem = emblemMap[list.id] ?? emblemMap[list.name];
				return emblem ? { ...list, emblem } : list;
			}),
		};
		Logger.debug(CTX, 'Merged emblems into cache snapshot', { emblemCount: Object.keys(emblemMap).length });
	}

	const getAllLists = async (): Promise<ListModel[]> => {
		ensureBackend();
		let lists: ListModel[];
		const showListIcons = settings.showListIcons !== false;
		if (backendKind === 'native') {
			if (!showListIcons) {
				lists = await backend.getAllLists();
			} else {
				const [backendLists, emblems] = await Promise.all([backend.getAllLists(), getEmblemMap()]);
				lists = backendLists;
				if (Object.keys(emblems).length > 0) {
					lists = lists.map((list) => {
						const emblem = emblems[list.id] ?? emblems[list.name];
						return emblem ? { ...list, emblem } : list;
					});
					Logger.debug(CTX, 'Enriched native lists with emblems from AppleScript', {
						listCount: lists.length,
						emblemCount: Object.keys(emblems).length,
					});
				}
			}
		} else {
			lists = await backend.getAllLists();
		}

		const cacheMode = settings.cacheMode ?? 'off';
		const shouldCache = cacheMode === 'lists' || cacheMode === 'full';
		if (shouldCache) {
			cacheSnapshot = {
				version: CACHE_VERSION,
				generatedAt: Date.now(),
				lists,
				remindersByListName: cacheSnapshot?.remindersByListName ?? {},
			};
		}

		return lists;
	};

	const getListMetaByName = async (listName: string | undefined | null): Promise<ListModel | null> => {
		if (!listName?.trim()) return null;
		const fromSnapshot = findListMetaByNameInLists(cacheSnapshot?.lists, listName);
		if (fromSnapshot) return fromSnapshot;
		try {
			const lists = await getAllLists();
			return findListMetaByNameInLists(lists, listName);
		} catch {
			return null;
		}
	};

	const getListsWithCountsAndSmart = async (forceFromBackend = false): Promise<{
		lists: ListModel[];
		listCounts: Record<string, number>;
		smart: SmartListCounts;
	}> => {
		ensureBackend();
		let lists: ListModel[];
		let listCounts: Record<string, number>;
		let smart: SmartListCounts;
		const cacheMode = settings.cacheMode ?? 'off';
		const useCacheFirst =
			!forceFromBackend &&
			(cacheMode === 'lists' || cacheMode === 'full') &&
			(cacheSnapshot?.lists?.length ?? 0) > 0;
		const showListIcons = settings.showListIcons !== false;
		const iconsLazy = settings.listIconsLoadMode === 'lazy';

		if (useCacheFirst) {
			// Use cached lists for first paint; only refresh counts (avoids full list fetch on restart).
			lists = cacheSnapshot!.lists;
			Logger.debug(CTX, 'Using cached lists for first paint', { listCount: lists.length });
			listCounts = await backend.getListCounts();
			smart = await backend.getSmartListCounts();
			// Merge latest counts into list objects for display
			lists = lists.map((list) => ({
				...list,
				reminderCount: listCounts[list.name] ?? list.reminderCount,
			}));
			return { lists, listCounts, smart };
		}

		if (backendKind === 'native') {
			const backendResult = await backend.getListsWithCountsAndSmart();
			({ lists, listCounts, smart } = backendResult);
			if (showListIcons && !iconsLazy) {
				const emblems = await getEmblemMap(forceFromBackend);
				if (Object.keys(emblems).length > 0) {
					lists = lists.map((list) => {
						const emblem = emblems[list.id] ?? emblems[list.name];
						return emblem ? { ...list, emblem } : list;
					});
					Logger.debug(CTX, 'Enriched native lists with emblems from AppleScript', {
						listCount: lists.length,
						emblemCount: Object.keys(emblems).length,
					});
				}
			}
		} else {
			const result = await backend.getListsWithCountsAndSmart();
			lists = result.lists;
			listCounts = result.listCounts;
			smart = result.smart;
		}

		const shouldCache = cacheMode === 'lists' || cacheMode === 'full';
		if (shouldCache) {
			cacheSnapshot = {
				version: CACHE_VERSION,
				generatedAt: Date.now(),
				lists: lists.map((list) => ({
					...list,
					reminderCount: listCounts[list.name] ?? list.reminderCount,
				})),
				remindersByListName: cacheSnapshot?.remindersByListName ?? {},
			};
		}

		return { lists, listCounts, smart };
	};

	const getListCounts = async (): Promise<Record<string, number>> => {
		ensureBackend();
		const counts = await backend.getListCounts();

		const cacheMode = settings.cacheMode ?? 'off';
		if ((cacheMode === 'lists' || cacheMode === 'full') && cacheSnapshot?.lists?.length) {
			cacheSnapshot = {
				...cacheSnapshot,
				lists: cacheSnapshot.lists.map((list) => ({
					...list,
					reminderCount: counts[list.name] ?? list.reminderCount,
				})),
			};
		}

		return counts;
	};

	const getSmartListCounts = async (): Promise<SmartListCounts> => {
		ensureBackend();
		return backend.getSmartListCounts();
	};

	const getReminders = async (
		list_name: ListModel['name'],
		options?: GetRemindersOptions,
	): Promise<ReminderModel[]> => {
		ensureBackend();
		const cacheMode = settings.cacheMode ?? 'off';
		const forceRefresh = options?.forceRefresh === true;

		if (forceRefresh && cacheMode === 'full' && cacheSnapshot?.remindersByListName?.[list_name]) {
			cacheSnapshot = dropRemindersListFromSnapshot(cacheSnapshot, list_name);
			syncAppleScriptBackendSnapshot();
		}

		if (cacheMode === 'full' && cacheSnapshot?.remindersByListName?.[list_name]) {
			return cacheSnapshot.remindersByListName[list_name];
		}

		const reminders = await backend.getReminders(list_name);

		if (cacheMode === 'full') {
			cacheSnapshot = {
				version: CACHE_VERSION,
				generatedAt: Date.now(),
				lists: cacheSnapshot?.lists ?? [],
				remindersByListName: {
					...(cacheSnapshot?.remindersByListName ?? {}),
					[list_name]: reminders,
				},
			};
			syncAppleScriptBackendSnapshot();
		}

		return reminders;
	};

	const toggleReminderDoneStatus = async (
		list_name: ListModel['name'],
		reminder_name: ReminderModel['name'],
	): Promise<ReminderModel> => {
		ensureBackend();
		return backend.toggleReminderDoneStatus(list_name, reminder_name);
	};

	const fetchReminderStatesByIdsImpl = async (
		uniqueIds: string[],
	): Promise<Record<string, ReminderLinkState | null>> => {
		const fetchGen = reminderStateCacheWriteGen;
		ensureBackend();
		Logger.debug(CTX, 'getReminderStatesByIds fetch', { requestedIds: uniqueIds.length });

		if (backendKind === 'native' && typeof backend.getReminderStatesByIds === 'function') {
			try {
				const nativeOut = await backend.getReminderStatesByIds(uniqueIds);
				const out: Record<string, ReminderLinkState | null> = {};
				for (const id of uniqueIds) {
					out[id] = fromBackendReminderState(nativeOut[id]);
				}
				Logger.debug(CTX, 'getReminderStatesByIds resolved via native backend', {
					requestedIds: uniqueIds.length,
					resolvedIds: Object.keys(out).length,
					missingIds: Object.values(out).filter((value) => value === null).length,
				});
				applyReminderStateCache(uniqueIds, out, fetchGen);
				return out;
			} catch (error) {
				Logger.error(CTX, 'getReminderStatesByIds failed via native backend; falling back to AppleScript', error);
			}
		}

		const idListLiteral = uniqueIds.map((id) => `"${escapeAppleScriptString(id)}"`).join(', ');
		const script = `tell application id "com.apple.reminders"
	set wantedIds to {${idListLiteral}}
	set out to {}
	repeat with rid in wantedIds
		try
			set rem to first reminder whose id is (rid as text)
			set remName to ""
			try
				set remName to name of rem
			end try
			set remBody to ""
			try
				set remBody to body of rem
			end try
			set remDue to ""
			try
				set remDue to due date of rem as text
			end try
			set remPriority to 0
			try
				set remPriority to priority of rem
			end try
			set remList to ""
			try
				set remList to name of container of rem
			end try
			set end of out to {|id|:(id of rem as text), |name|:remName, |completed|:(completed of rem), |dueDate|:remDue, |priority|:remPriority, |body|:remBody, |listName|:remList}
		on error
			set end of out to {|id|:(rid as text), |missing|:true}
		end try
	end repeat
	return out
end tell`;

		try {
			const raw = await executor(script, null, { operation: 'getReminderStatesByIds' });
			const normalized = normalizeAppleScriptResult(raw);
			const out: Record<string, ReminderLinkState | null> = {};
			if (Array.isArray(normalized)) {
				for (const item of normalized) {
					const normalizedItem = normalizeAppleScriptResult(item);
					if (!normalizedItem || typeof normalizedItem !== 'object') continue;
					const parsed = parseReminderLinkState(normalizedItem);
					const record = normalizedItem as Record<string, unknown>;
					const idValue = readAppleScriptRecordField(record, 'id');
					const id = idValue != null ? String(idValue) : parsed?.id;
					if (!id) continue;
					out[id] = parsed;
				}
			} else if (normalized && typeof normalized === 'object') {
				const parsed = parseReminderLinkState(normalized);
				const record = normalized as Record<string, unknown>;
				const idValue = readAppleScriptRecordField(record, 'id');
				const id = idValue != null ? String(idValue) : parsed?.id;
				if (id) out[id] = parsed;
			}
			for (const id of uniqueIds) {
				if (!(id in out)) out[id] = null;
			}
			Logger.debug(CTX, 'getReminderStatesByIds resolved', {
				requestedIds: uniqueIds.length,
				resolvedIds: Object.keys(out).length,
				missingIds: Object.values(out).filter((value) => value === null).length,
			});
			applyReminderStateCache(uniqueIds, out, fetchGen);
			return out;
		} catch (error) {
			Logger.error(CTX, 'getReminderStatesByIds failed', error);
			throw normalizePermissionError(error);
		}
	};

	const getReminderStatesByIds = async (
		ids: string[],
		options?: GetReminderStatesByIdsOptions,
	): Promise<Record<string, ReminderLinkState | null>> => {
		const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
		if (uniqueIds.length === 0) return {};

		if (options?.bypassCache) {
			return fetchReminderStatesByIdsImpl(uniqueIds);
		}

		const now = Date.now();
		const out: Record<string, ReminderLinkState | null> = {};
		const missing: string[] = [];
		for (const id of uniqueIds) {
			const hit = reminderStateCache.get(id);
			if (hit && now - hit.ts < REMINDER_STATE_CACHE_TTL_MS) {
				out[id] = hit.value;
			} else {
				missing.push(id);
			}
		}
		if (missing.length === 0) {
			return out;
		}

		const sortedKey = [...missing].sort().join('\0');
		let p = reminderStatesInFlight.get(sortedKey);
		if (!p) {
			p = fetchReminderStatesByIdsImpl(missing).finally(() => {
				reminderStatesInFlight.delete(sortedKey);
			});
			reminderStatesInFlight.set(sortedKey, p);
		}
		const fetched = await p;
		return { ...out, ...fetched };
	};

	const setReminderCompletedById = async (
		id: string,
		completed: boolean,
	): Promise<ReminderLinkState | null> => {
		const trimmed = id.trim();
		if (!trimmed) return null;
		invalidateReminderStateCacheForIds([trimmed]);
		ensureBackend();
		Logger.debug(CTX, 'setReminderCompletedById invoked', { id: trimmed, completed });

		if (backendKind === 'native' && typeof backend.setReminderCompletedById === 'function') {
			try {
				const nativeResult = await backend.setReminderCompletedById(trimmed, completed);
				const parsedNative = fromBackendReminderState(nativeResult);
				if (parsedNative?.completed === completed) {
					Logger.debug(CTX, 'setReminderCompletedById succeeded via native backend', {
						id: trimmed,
						completed: parsedNative.completed,
					});
					reminderStateCache.set(trimmed, { value: parsedNative, ts: Date.now() });
					return parsedNative;
				}
				Logger.debug(CTX, 'setReminderCompletedById native backend returned unverified result; falling back to AppleScript verification', {
					id: trimmed,
					requestedCompleted: completed,
					parsedCompleted: parsedNative?.completed,
				});
			} catch (error) {
				Logger.error(CTX, 'setReminderCompletedById failed via native backend; falling back to AppleScript', error);
			}
		}

		const script = `tell application id "com.apple.reminders"
	try
		set rem to first reminder whose id is "${escapeAppleScriptString(trimmed)}"
		set completed of rem to ${completed ? 'true' : 'false'}
		set remName to ""
		try
			set remName to name of rem
		end try
		set remBody to ""
		try
			set remBody to body of rem
		end try
		set remDue to ""
		try
			set remDue to due date of rem as text
		end try
		set remPriority to 0
		try
			set remPriority to priority of rem
		end try
		set remList to ""
		try
			set remList to name of container of rem
		end try
		return {|ok|:true, |id|:(id of rem as text), |name|:remName, |completed|:(completed of rem), |dueDate|:remDue, |priority|:remPriority, |body|:remBody, |listName|:remList}
	on error
		return {|ok|:false, |id|:"${escapeAppleScriptString(trimmed)}"}
	end try
end tell`;

		try {
			const raw = await executor(script, null, { operation: 'setReminderCompletedById' });
			const normalized = normalizeAppleScriptResult(raw);
			const record = normalized && typeof normalized === 'object' ? (normalized as Record<string, unknown>) : null;
			const parsed = record ? parseReminderLinkState(record) : null;
			const ok = record ? readAppleScriptRecordField(record, 'ok') : undefined;

			if (ok === true && parsed?.completed === completed) {
				Logger.debug(CTX, 'setReminderCompletedById succeeded', {
					id: trimmed,
					completed: parsed.completed,
				});
				reminderStateCache.set(trimmed, { value: parsed, ts: Date.now() });
				return parsed;
			}

			Logger.debug(CTX, 'setReminderCompletedById returned unverified result; reading back reminder state', {
				id: trimmed,
				completed,
				ok,
				parsedCompleted: parsed?.completed,
			});

			const states = await getReminderStatesByIds([trimmed], { bypassCache: true });
			const verified = states[trimmed] ?? null;
			if (verified?.completed === completed) {
				Logger.debug(CTX, 'setReminderCompletedById verified by follow-up state read', {
					id: trimmed,
					completed: verified.completed,
				});
				return verified;
			}

			Logger.debug(CTX, 'setReminderCompletedById could not verify requested completion state', {
				id: trimmed,
				requestedCompleted: completed,
				verifiedCompleted: verified?.completed,
				verifiedExists: Boolean(verified),
			});
			return null;
		} catch (error) {
			Logger.error(CTX, `setReminderCompletedById failed for ${trimmed} (completed=${completed})`, error);
			throw normalizePermissionError(error);
		}
	};

	return {
		getAllLists,
		getListMetaByName,
		getListsWithCountsAndSmart,
		getListCounts,
		getSmartListCounts,
		getReminders,
		toggleReminderDoneStatus,
		getReminderStatesByIds,
		setReminderCompletedById,
		getEmblemMap,
		mergeEmblemsIntoCache,

		setLogger: (func: (arg: any, clearAfter: number | undefined) => void) => {
			Logger.setStatusBarLogger((msg, disappearIn) => func(msg, disappearIn));
		},

		setSettings: (_settings: AppleRemindersPluginSettings) => {
			settings = _settings;
			backend.setSettings?.(settings);
			ensureBackend();
		},

		getSettings: () => settings,

		setCacheSnapshot: (snapshot: RemindersCacheSnapshot | null) => {
			cacheSnapshot = snapshot;
			if (backend instanceof AppleScriptBackend && snapshot) {
				backend.setCacheSnapshot(snapshot);
			}
		},

		getCacheSnapshot: (): RemindersCacheSnapshot | null => cacheSnapshot,

		/** Promise that resolves when the plugin has finished attempting to load the cache. Await before first getListsWithCountsAndSmart to avoid race. */
		whenCacheReady: (): Promise<void> => cacheHydrationPromise,

		/** Called by the plugin after loadSnapshot() has completed (success or failure). */
		setCacheHydrationDone: () => {
			resolveCacheHydration();
		},

		getHelperStatus: (): HelperStatus => {
			const helper = resolveHelperPath(pluginDir);
			return {
				found: helper.executable || (helper.path !== null),
				location: helper.location,
				path: helper.path,
				executable: helper.executable,
				activeBackend: backendKind,
				lastError: helper.error,
			};
		},

		removeHelper: (location: HelperLocation): { success: boolean; error: string | null } => {
			const result = removeHelperFromDisk(location, pluginDir);
			if (result.success) {
				resolvedHelperPath = null;
				ensureBackend();
			}
			return result;
		},

		getPluginHelperPath: () => getPluginHelperPath(pluginDir),
		getGlobalHelperPath,
	};
})();
