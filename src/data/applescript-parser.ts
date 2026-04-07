/**
 * Utilities for escaping values injected into AppleScript strings and for
 * parsing the text-based result format that node-osascript returns.
 *
 * AppleScript results arrive as a string representation of AppleScript
 * records/lists (e.g. `{name:"Reminders", id:"x-apple-reminder://…"}`).
 * The functions below hand-parse that format into plain JS objects/arrays
 * so the rest of the plugin can treat them as regular data.
 */

export function escapeAppleScriptString(value: string): string {
	return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

interface AppleScriptParseCursor {
	text: string;
	index: number;
}

function skipWhitespace(cursor: AppleScriptParseCursor): void {
	while (cursor.index < cursor.text.length && /\s/.test(cursor.text[cursor.index])) {
		cursor.index += 1;
	}
}

function parseString(cursor: AppleScriptParseCursor): string {
	let out = '';
	cursor.index += 1; // opening quote
	while (cursor.index < cursor.text.length) {
		const ch = cursor.text[cursor.index];
		cursor.index += 1;
		if (ch === '"') break;
		if (ch === '\\') {
			const next = cursor.text[cursor.index];
			if (next == null) break;
			cursor.index += 1;
			if (next === 'n') out += '\n';
			else if (next === 'r') out += '\r';
			else if (next === 't') out += '\t';
			else out += next;
			continue;
		}
		out += ch;
	}
	return out;
}

function parseBareToken(token: string): unknown {
	const trimmed = token.trim();
	if (!trimmed) return '';
	if (trimmed === 'true') return true;
	if (trimmed === 'false') return false;
	if (trimmed === 'missing value') return 'missing value';
	if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
	return trimmed;
}

function bracedLooksLikeRecord(text: string, startIndex: number): boolean {
	let depth = 0;
	let inString = false;
	let escaped = false;
	for (let i = startIndex; i < text.length; i++) {
		const ch = text[i];
		if (inString) {
			if (escaped) { escaped = false; continue; }
			if (ch === '\\') { escaped = true; continue; }
			if (ch === '"') inString = false;
			continue;
		}
		if (ch === '"') { inString = true; continue; }
		if (ch === '{') { depth += 1; continue; }
		if (ch === '}') {
			if (depth === 0) break;
			depth -= 1;
			continue;
		}
		if (ch === ',' && depth === 0) break;
		if (ch === ':' && depth === 0) return true;
	}
	return false;
}

function parseKey(cursor: AppleScriptParseCursor): string {
	skipWhitespace(cursor);
	if (cursor.index >= cursor.text.length) return '';

	const ch = cursor.text[cursor.index];
	if (ch === '|') {
		cursor.index += 1;
		const start = cursor.index;
		while (cursor.index < cursor.text.length && cursor.text[cursor.index] !== '|') {
			cursor.index += 1;
		}
		const key = cursor.text.slice(start, cursor.index).trim();
		if (cursor.text[cursor.index] === '|') cursor.index += 1;
		return key;
	}
	if (ch === '"') {
		return parseString(cursor).trim();
	}

	const start = cursor.index;
	while (cursor.index < cursor.text.length) {
		const current = cursor.text[cursor.index];
		if (current === ':' || current === ',' || current === '}') break;
		cursor.index += 1;
	}
	return cursor.text.slice(start, cursor.index).trim();
}

function parseValue(cursor: AppleScriptParseCursor): unknown {
	skipWhitespace(cursor);
	if (cursor.index >= cursor.text.length) return null;

	const ch = cursor.text[cursor.index];
	if (ch === '{') return parseBraced(cursor);
	if (ch === '"') return parseString(cursor);

	const start = cursor.index;
	while (cursor.index < cursor.text.length) {
		const current = cursor.text[cursor.index];
		if (current === ',' || current === '}') break;
		cursor.index += 1;
	}
	return parseBareToken(cursor.text.slice(start, cursor.index));
}

function parseBraced(cursor: AppleScriptParseCursor): unknown {
	cursor.index += 1; // opening {
	skipWhitespace(cursor);
	if (cursor.text[cursor.index] === '}') {
		cursor.index += 1;
		return [];
	}

	if (bracedLooksLikeRecord(cursor.text, cursor.index)) {
		const out: Record<string, unknown> = {};
		while (cursor.index < cursor.text.length) {
			skipWhitespace(cursor);
			if (cursor.text[cursor.index] === '}') { cursor.index += 1; break; }
			const key = parseKey(cursor);
			skipWhitespace(cursor);
			if (cursor.text[cursor.index] !== ':') break;
			cursor.index += 1;
			const value = parseValue(cursor);
			if (key) out[key] = value;
			skipWhitespace(cursor);
			if (cursor.text[cursor.index] === ',') { cursor.index += 1; continue; }
			if (cursor.text[cursor.index] === '}') { cursor.index += 1; break; }
		}
		return out;
	}

	const out: unknown[] = [];
	while (cursor.index < cursor.text.length) {
		skipWhitespace(cursor);
		if (cursor.text[cursor.index] === '}') { cursor.index += 1; break; }
		out.push(parseValue(cursor));
		skipWhitespace(cursor);
		if (cursor.text[cursor.index] === ',') { cursor.index += 1; continue; }
		if (cursor.text[cursor.index] === '}') { cursor.index += 1; break; }
	}
	return out;
}

function parseResultString(raw: string): unknown {
	const cursor: AppleScriptParseCursor = { text: raw.trim(), index: 0 };
	if (!cursor.text) return raw;
	return parseValue(cursor);
}

/**
 * When node-osascript returns a raw string that looks like an AppleScript
 * record/list literal, parse it into a JS object/array. Non-string values
 * (already parsed by node-osascript) pass through unchanged.
 */
export function normalizeAppleScriptResult(raw: unknown): unknown {
	if (typeof raw !== 'string') return raw;
	const trimmed = raw.trim();
	if (!trimmed || !trimmed.startsWith('{')) return raw;
	try {
		return parseResultString(trimmed);
	} catch {
		return raw;
	}
}

/**
 * Read a field from an AppleScript record object, checking both the plain key
 * and the pipe-quoted form (e.g. `|due date|`) that AppleScript uses for keys
 * containing spaces.
 */
export function readAppleScriptRecordField(raw: Record<string, unknown>, key: string): unknown {
	if (Object.prototype.hasOwnProperty.call(raw, key)) return raw[key];
	const wrapped = `|${key}|`;
	if (Object.prototype.hasOwnProperty.call(raw, wrapped)) return raw[wrapped];
	return undefined;
}
