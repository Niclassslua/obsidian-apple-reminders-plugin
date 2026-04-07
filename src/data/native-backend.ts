import { spawn } from 'child_process';
import { Logger } from './logger';
import { RemindersPermissionError, isRemindersPermissionError } from './errors';
import type { RemindersBackend } from './reminders-backend';
import type { ReminderStateModel } from './reminders-backend';
import { parseNativeCliReminderRecord } from './reminder-link-state';
import type { ListModel, ReminderModel, SmartListCounts } from '../models/shared.models';
import type { AppleRemindersPluginSettings } from '../models/settings.types';

const CTX = 'NativeBackend';

interface CliErrorPayload {
	error?: string;
	code?: number;
	domain?: string;
}

function runHelper(helperPath: string, args: string[]): Promise<any> {
	return new Promise((resolve, reject) => {
		Logger.debug(CTX, 'Spawning native helper', { helperPath, args });

		const child = spawn(helperPath, args, {
			stdio: ['ignore', 'pipe', 'pipe'],
		});

		let stdout = '';
		let stderr = '';

		child.stdout.on('data', (data: Buffer) => {
			stdout += data.toString('utf8');
		});
		child.stderr.on('data', (data: Buffer) => {
			stderr += data.toString('utf8');
		});

		child.on('error', (err) => {
			Logger.error(CTX, 'Failed to spawn native helper', { helperPath, args, err });
			reject(err);
		});

		child.on('close', (code) => {
			if (code !== 0) {
				Logger.error(CTX, 'Native helper exited with error', { code, stderr: stderr.slice(0, 500), args, helperPath });
				try {
					const parsed = JSON.parse(stdout) as CliErrorPayload;
					reject(new Error(parsed.error ?? `Native helper failed with code ${code}`));
				} catch {
					reject(new Error(stderr || `Native helper failed with code ${code}`));
				}
				return;
			}

			try {
				const parsed = JSON.parse(stdout);
				Logger.debug(CTX, 'Native helper completed successfully', {
					args,
					stdoutLength: stdout.length,
					preview: stdout.length > 200 ? `${stdout.slice(0, 200)}…` : stdout,
				});
				resolve(parsed);
			} catch (err) {
				Logger.error(CTX, 'Failed to parse native helper JSON', { err, stdoutSnippet: stdout.slice(0, 300), args });
				reject(err);
			}
		});
	});
}

export class NativeCliBackend implements RemindersBackend {
	private readonly helperPath: string;

	constructor(helperPath: string) {
		this.helperPath = helperPath;
	}

	setSettings(_settings: AppleRemindersPluginSettings): void {
		// Reserved for future tuning (e.g. timeouts).
	}

	private async run(args: string[]): Promise<any> {
		try {
			return await runHelper(this.helperPath, args);
		} catch (error) {
			if (isRemindersPermissionError(error)) {
				throw new RemindersPermissionError(
					'Obsidian does not have permission to access Reminders. Go to System Settings → Privacy & Security → Reminders and allow Obsidian.',
				);
			}
			throw error;
		}
	}

	async getAllLists(): Promise<ListModel[]> {
		return (await this.run(['lists'])) as ListModel[];
	}

	async getListsWithCountsAndSmart(): Promise<{
		lists: ListModel[];
		listCounts: Record<string, number>;
		smart: SmartListCounts;
	}> {
		const [lists, listCounts, smart] = await Promise.all([
			this.getAllLists(),
			this.getListCounts(),
			this.getSmartListCounts(),
		]);
		return { lists, listCounts, smart };
	}

	async getListCounts(): Promise<Record<string, number>> {
		return (await this.run(['list-counts'])) as Record<string, number>;
	}

	async getSmartListCounts(): Promise<SmartListCounts> {
		return (await this.run(['smart-counts'])) as SmartListCounts;
	}

	async getReminders(listName: string): Promise<ReminderModel[]> {
		const name = String(listName ?? '').trim();
		return (await this.run(['reminders', '--list', name])) as ReminderModel[];
	}

	async toggleReminderDoneStatus(listName: string, reminderName: string): Promise<ReminderModel> {
		return (await this.run(['toggle', '--list', listName, '--reminder', reminderName])) as ReminderModel;
	}

	async getReminderStatesByIds(ids: string[]): Promise<Record<string, ReminderStateModel | null>> {
		const uniqueIds = Array.from(new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean)));
		if (uniqueIds.length === 0) return {};
		const raw = await this.run(['states', '--ids', uniqueIds.join(',')]);
		const out: Record<string, ReminderStateModel | null> = {};
		if (Array.isArray(raw)) {
			for (const item of raw) {
				const parsed = parseNativeCliReminderRecord(item);
				const id = item?.id != null ? String(item.id) : parsed?.id;
				if (!id) continue;
				out[id] = parsed;
			}
		}
		for (const id of uniqueIds) {
			if (!(id in out)) out[id] = null;
		}
		return out;
	}

	async setReminderCompletedById(id: string, completed: boolean): Promise<ReminderStateModel | null> {
		const trimmed = String(id ?? '').trim();
		if (!trimmed) return null;
		const raw = await this.run([
			'set-completed',
			'--id',
			trimmed,
			'--completed',
			completed ? 'true' : 'false',
		]);
		if (!raw || raw.ok !== true) return null;
		return parseNativeCliReminderRecord(raw);
	}
}
