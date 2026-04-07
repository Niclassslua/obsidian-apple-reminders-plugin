export class RemindersPermissionError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'RemindersPermissionError';
	}
}

export const isRemindersPermissionError = (error: unknown): boolean => {
	if (!error) return false;
	if (error instanceof RemindersPermissionError) return true;

	const anyErr = error as any;
	const message = String(anyErr?.message ?? anyErr ?? '');
	const lower = message.toLowerCase();

	return (
		lower.includes('not authorized') ||
		lower.includes('not authorised') ||
		lower.includes('access not granted') ||
		(lower.includes('eventstore') && lower.includes('denied'))
	);
};

export function normalizePermissionError(error: unknown): Error {
	if (isRemindersPermissionError(error)) {
		return new RemindersPermissionError(
			'Obsidian does not have permission to access Reminders. Go to System Settings → Privacy & Security → Reminders and allow Obsidian.',
		);
	}
	if (error instanceof Error) return error;
	return new Error(String(error));
}
