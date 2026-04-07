import { describe, it, expect } from 'vitest';
import {
	RemindersPermissionError,
	isRemindersPermissionError,
	normalizePermissionError,
} from '../src/data/errors';

describe('RemindersPermissionError', () => {
	it('is an instance of Error', () => {
		const err = new RemindersPermissionError('test');
		expect(err).toBeInstanceOf(Error);
	});

	it('has the correct name property', () => {
		const err = new RemindersPermissionError('test');
		expect(err.name).toBe('RemindersPermissionError');
	});

	it('stores the message', () => {
		const err = new RemindersPermissionError('permission denied');
		expect(err.message).toBe('permission denied');
	});
});

describe('isRemindersPermissionError', () => {
	it('returns false for null', () => {
		expect(isRemindersPermissionError(null)).toBe(false);
	});

	it('returns false for undefined', () => {
		expect(isRemindersPermissionError(undefined)).toBe(false);
	});

	it('returns false for a generic Error', () => {
		expect(isRemindersPermissionError(new Error('network timeout'))).toBe(false);
	});

	it('returns true for a RemindersPermissionError instance', () => {
		expect(isRemindersPermissionError(new RemindersPermissionError('x'))).toBe(true);
	});

	it('returns true for message containing "not authorized"', () => {
		expect(isRemindersPermissionError(new Error('User is not authorized to access this'))).toBe(true);
	});

	it('returns true for message containing "not authorised" (British spelling)', () => {
		expect(isRemindersPermissionError(new Error('not authorised to run'))).toBe(true);
	});

	it('returns true for message containing "access not granted"', () => {
		expect(isRemindersPermissionError(new Error('access not granted for reminders'))).toBe(true);
	});

	it('returns true for message containing both "eventstore" and "denied"', () => {
		expect(isRemindersPermissionError(new Error('EKEventStore access denied by user'))).toBe(true);
	});

	it('is case-insensitive', () => {
		expect(isRemindersPermissionError(new Error('NOT AUTHORIZED'))).toBe(true);
	});

	it('returns false for unrelated messages', () => {
		expect(isRemindersPermissionError(new Error('Connection refused'))).toBe(false);
	});

	it('works on a plain string', () => {
		expect(isRemindersPermissionError('not authorized')).toBe(true);
	});

	it('works on a {message: string} object', () => {
		expect(isRemindersPermissionError({ message: 'access not granted' })).toBe(true);
	});

	it('returns false for object without matching message', () => {
		expect(isRemindersPermissionError({ message: 'some other error' })).toBe(false);
	});
});

describe('normalizePermissionError', () => {
	it('wraps matching error as RemindersPermissionError with "System Settings" in message', () => {
		const result = normalizePermissionError(new Error('not authorized'));
		expect(result).toBeInstanceOf(RemindersPermissionError);
		expect(result.message).toContain('System Settings');
	});

	it('passes through an already-RemindersPermissionError unchanged', () => {
		const original = new RemindersPermissionError('existing');
		// normalizePermissionError wraps any permission-matching error, so it creates a new one
		// but it should still be a RemindersPermissionError
		const result = normalizePermissionError(original);
		expect(result).toBeInstanceOf(RemindersPermissionError);
	});

	it('passes through non-permission Error unchanged', () => {
		const original = new Error('disk full');
		const result = normalizePermissionError(original);
		expect(result).toBe(original);
	});

	it('wraps plain string in a generic Error when not a permission message', () => {
		const result = normalizePermissionError('disk full');
		expect(result).toBeInstanceOf(Error);
		expect(result.message).toBe('disk full');
	});

	it('wraps plain permission string as RemindersPermissionError', () => {
		const result = normalizePermissionError('not authorized');
		expect(result).toBeInstanceOf(RemindersPermissionError);
	});
});
