import { executor } from './apple-integration';

/** Normalize emblem from AppleScript (e.g. "symbol 1" -> "symbol1") for list-appearance mapping. */
export function normalizeEmblem(raw: unknown): string | undefined {
	if (raw == null || raw === 'missing value') return undefined;
	const s = String(raw).trim();
	if (!s) return undefined;
	return s.replace(/\s+/g, '');
}

/**
 * Minimal script: use "emblem of L" (Reminders exposes list icon as emblem), fallback to symbol.
 * Application id works in any locale (e.g. "Erinnerungen" on German).
 * Minimal is fastest in practice (~3.1s); other approaches are slower or fail with -1728 on Reminders.
 */
const EMBLEM_SCRIPT_MINIMAL = `tell application id "com.apple.reminders"
	set out to {}
	repeat with L in (every list)
		set listName to name of L
		set listId to id of L
		set listEmblem to missing value
		try
			set listEmblem to emblem of L
		end try
		if listEmblem is missing value then
			try
				set listEmblem to symbol of L
			end try
		end if
		set end of out to {name:listName, id:listId, symbol:listEmblem, emblem:listEmblem}
	end repeat
	return out
end tell`;

/** Fallback when minimal script fails (e.g. older macOS). */
const EMBLEM_SCRIPT_LEGACY = 'tell application id "com.apple.reminders" to return properties of lists';

function parseEmblemResult(result: unknown): Record<string, string> {
	if (!Array.isArray(result)) return {};
	const byName: Record<string, string> = {};
	const byId: Record<string, string> = {};
	for (const item of result as any[]) {
		if (!item || typeof item !== 'object') continue;
		const emblem = normalizeEmblem(item.symbol ?? item.emblem ?? item.icon) ?? undefined;
		if (!emblem) continue;
		const name = item.name ?? item.title;
		const id = item.id;
		if (typeof name === 'string' && name) byName[name] = emblem;
		if (id != null && id !== 'missing value' && String(id).trim()) byId[String(id)] = emblem;
	}
	return { ...byId, ...byName };
}

/** Fetch list emblems via AppleScript (Reminders exposes symbol in list; EventKit does not). */
export async function fetchListEmblems(): Promise<Record<string, string>> {
	try {
		const result = await executor(EMBLEM_SCRIPT_MINIMAL, null, { operation: 'fetchListEmblems' });
		return parseEmblemResult(result);
	} catch {
		const result = await executor(EMBLEM_SCRIPT_LEGACY, null, { operation: 'fetchListEmblems_legacy' });
		return parseEmblemResult(result);
	}
}
