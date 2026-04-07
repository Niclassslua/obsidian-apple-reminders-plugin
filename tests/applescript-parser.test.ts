import { describe, it, expect } from 'vitest';
import {
	escapeAppleScriptString,
	normalizeAppleScriptResult,
	readAppleScriptRecordField,
} from '../src/data/applescript-parser';

describe('escapeAppleScriptString', () => {
	it('passes through plain strings unchanged', () => {
		expect(escapeAppleScriptString('hello world')).toBe('hello world');
	});

	it('escapes double quotes', () => {
		expect(escapeAppleScriptString('say "hello"')).toBe('say \\"hello\\"');
	});

	it('escapes backslashes', () => {
		expect(escapeAppleScriptString('C:\\path')).toBe('C:\\\\path');
	});

	it('escapes both backslashes and double quotes', () => {
		expect(escapeAppleScriptString('a\\"b')).toBe('a\\\\\\"b');
	});

	it('handles empty string', () => {
		expect(escapeAppleScriptString('')).toBe('');
	});
});

describe('normalizeAppleScriptResult', () => {
	it('passes through non-string values unchanged', () => {
		expect(normalizeAppleScriptResult(42)).toBe(42);
		expect(normalizeAppleScriptResult(null)).toBe(null);
		expect(normalizeAppleScriptResult(true)).toBe(true);
		const arr = [1, 2];
		expect(normalizeAppleScriptResult(arr)).toBe(arr);
	});

	it('passes through strings that do not start with {', () => {
		expect(normalizeAppleScriptResult('hello')).toBe('hello');
		expect(normalizeAppleScriptResult('')).toBe('');
	});

	it('parses empty braces as empty array', () => {
		expect(normalizeAppleScriptResult('{}')).toEqual([]);
	});

	it('parses flat string list', () => {
		expect(normalizeAppleScriptResult('{"a", "b", "c"}')).toEqual(['a', 'b', 'c']);
	});

	it('parses flat number list', () => {
		expect(normalizeAppleScriptResult('{1, 2, 3}')).toEqual([1, 2, 3]);
	});

	it('parses mixed list', () => {
		expect(normalizeAppleScriptResult('{"hello", 42, true}')).toEqual(['hello', 42, true]);
	});

	it('parses nested list', () => {
		expect(normalizeAppleScriptResult('{{"a", "b"}, {"c"}}')).toEqual([['a', 'b'], ['c']]);
	});

	it('parses a simple record', () => {
		expect(normalizeAppleScriptResult('{name:"Reminders", count:3}')).toEqual({
			name: 'Reminders',
			count: 3,
		});
	});

	it('parses record with missing value sentinel', () => {
		const result = normalizeAppleScriptResult('{due:missing value}') as Record<string, unknown>;
		expect(result['due']).toBe('missing value');
	});

	it('parses record with pipe-quoted key', () => {
		const result = normalizeAppleScriptResult('{|due date|:"2024-01-01"}') as Record<string, unknown>;
		expect(result['due date']).toBe('2024-01-01');
	});

	it('parses nested record', () => {
		const result = normalizeAppleScriptResult('{outer:{inner:"val"}}') as Record<string, unknown>;
		expect((result['outer'] as Record<string, unknown>)['inner']).toBe('val');
	});

	it('parses list of records', () => {
		const result = normalizeAppleScriptResult('{{id:"1", name:"A"}, {id:"2", name:"B"}}') as unknown[];
		expect(result).toHaveLength(2);
		expect((result[0] as Record<string, unknown>)['id']).toBe('1');
		expect((result[1] as Record<string, unknown>)['name']).toBe('B');
	});

	it('parses boolean tokens', () => {
		const result = normalizeAppleScriptResult('{done:true, active:false}') as Record<string, unknown>;
		expect(result['done']).toBe(true);
		expect(result['active']).toBe(false);
	});

	it('parses numeric tokens', () => {
		const result = normalizeAppleScriptResult('{priority:5}') as Record<string, unknown>;
		expect(result['priority']).toBe(5);
	});

	it('parses negative numbers', () => {
		const result = normalizeAppleScriptResult('{offset:-3}') as Record<string, unknown>;
		expect(result['offset']).toBe(-3);
	});

	it('does not throw on malformed input', () => {
		expect(() => normalizeAppleScriptResult('{unclosed')).not.toThrow();
	});
});

describe('readAppleScriptRecordField', () => {
	it('reads a plain key', () => {
		expect(readAppleScriptRecordField({ name: 'Reminders' }, 'name')).toBe('Reminders');
	});

	it('reads a pipe-form key (key stored with pipes)', () => {
		const raw: Record<string, unknown> = { '|due date|': '2024-01-01' };
		expect(readAppleScriptRecordField(raw, 'due date')).toBe('2024-01-01');
	});

	it('reads a key stored without pipes', () => {
		const raw: Record<string, unknown> = { 'due date': '2024-01-01' };
		expect(readAppleScriptRecordField(raw, 'due date')).toBe('2024-01-01');
	});

	it('returns undefined for missing key', () => {
		expect(readAppleScriptRecordField({ name: 'x' }, 'id')).toBeUndefined();
	});
});
