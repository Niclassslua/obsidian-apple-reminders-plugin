import { Logger } from './logger';
import type { ListModel, ReminderModel } from '../models/shared.models';

const CTX = 'FileCacheStore';
export const CACHE_VERSION = 1;

export interface RemindersCacheSnapshot {
	version: number;
	generatedAt: number;
	lists: ListModel[];
	remindersByListName?: Record<string, ReminderModel[]>;
}

export class FileCacheStore {
	private readonly cachePath: string;

	constructor(
		private readonly adapter: {
			read: (path: string) => Promise<string>;
			write: (path: string, data: string) => Promise<void>;
			exists?: (path: string) => Promise<boolean>;
			mkdir?: (path: string) => Promise<void>;
		} | null,
		pluginId: string,
	) {
		this.cachePath = `.obsidian/plugins/${pluginId}/cache.json`;
	}

	async loadSnapshot(): Promise<RemindersCacheSnapshot | null> {
		if (!this.adapter) return null;

		try {
			if (this.adapter.exists) {
				const exists = await this.adapter.exists(this.cachePath);
				if (!exists) return null;
			}

			const raw = await this.adapter.read(this.cachePath);
			if (!raw) return null;

			const parsed = JSON.parse(raw) as RemindersCacheSnapshot;
			if (!parsed || typeof parsed !== 'object') return null;

			if (parsed.version !== CACHE_VERSION) {
				Logger.debug(CTX, `Ignoring cache snapshot with mismatched version: ${parsed.version}`);
				return null;
			}

			return parsed;
		} catch (error) {
			Logger.debug(CTX, 'Failed to load cache snapshot; ignoring and continuing without cache.', error);
			return null;
		}
	}

	async saveSnapshot(snapshot: RemindersCacheSnapshot): Promise<void> {
		if (!this.adapter) return;

		try {
			const dir = this.cachePath.substring(0, this.cachePath.lastIndexOf('/'));
			if (this.adapter.mkdir) {
				try {
					await this.adapter.mkdir(dir);
				} catch {
					// Directory may already exist or mkdir may not be supported; ignore.
				}
			}

			const payload: RemindersCacheSnapshot = {
				...snapshot,
				version: CACHE_VERSION,
				generatedAt: Date.now(),
			};

			await this.adapter.write(this.cachePath, JSON.stringify(payload));
		} catch (error) {
			Logger.error(CTX, 'Failed to save cache snapshot', error);
		}
	}
}

