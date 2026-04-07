import { Logger } from './logger';

const CTX = 'LinkRegistry';
const REGISTRY_VERSION = 1;

export interface LinkedNoteEntry {
	reminderId: string;
	notePath: string;
	listName: string;
	createdAt: number;
}

export interface LinkRegistryData {
	version: number;
	links: Record<string, LinkedNoteEntry>;
}

type VaultAdapter = {
	read: (path: string) => Promise<string>;
	write: (path: string, data: string) => Promise<void>;
	exists?: (path: string) => Promise<boolean>;
	mkdir?: (path: string) => Promise<void>;
} | null;

export class LinkRegistry {
	private readonly registryPath: string;
	private links = new Map<string, LinkedNoteEntry>();
	private notePathIndex = new Map<string, string>();
	private dirty = false;
	private saveInFlight = false;
	private pendingSave = false;

	constructor(
		private readonly adapter: VaultAdapter,
		pluginId: string,
	) {
		this.registryPath = `.obsidian/plugins/${pluginId}/link-registry.json`;
	}

	async load(): Promise<void> {
		if (!this.adapter) return;

		try {
			if (this.adapter.exists) {
				const exists = await this.adapter.exists(this.registryPath);
				if (!exists) {
					Logger.debug(CTX, 'No link registry file found; starting empty');
					return;
				}
			}

			const raw = await this.adapter.read(this.registryPath);
			if (!raw) return;

			const parsed = JSON.parse(raw) as LinkRegistryData;
			if (!parsed || typeof parsed !== 'object') return;

			if (parsed.version !== REGISTRY_VERSION) {
				Logger.debug(CTX, `Ignoring link registry with mismatched version: ${parsed.version}`);
				return;
			}

			for (const [id, entry] of Object.entries(parsed.links)) {
				this.links.set(id, entry);
				this.notePathIndex.set(entry.notePath, id);
			}

			Logger.debug(CTX, 'Link registry loaded', { linkCount: this.links.size });
		} catch (error) {
			Logger.debug(CTX, 'Failed to load link registry; starting empty', error);
		}
	}

	private async save(): Promise<void> {
		if (!this.adapter || !this.dirty) return;

		try {
			const dir = this.registryPath.substring(0, this.registryPath.lastIndexOf('/'));
			if (this.adapter.mkdir) {
				try {
					await this.adapter.mkdir(dir);
				} catch {
					// Directory may already exist; ignore.
				}
			}

			const data: LinkRegistryData = {
				version: REGISTRY_VERSION,
				links: Object.fromEntries(this.links),
			};

			await this.adapter.write(this.registryPath, JSON.stringify(data, null, '\t'));
			this.dirty = false;
		} catch (error) {
			Logger.error(CTX, 'Failed to save link registry', error);
		}
	}

	private scheduleSave(): void {
		if (this.saveInFlight) {
			this.pendingSave = true;
			return;
		}
		void this.flushSave();
	}

	private async flushSave(): Promise<void> {
		this.saveInFlight = true;
		try {
			await this.save();
		} finally {
			this.saveInFlight = false;
			if (this.pendingSave) {
				this.pendingSave = false;
				void this.flushSave();
			}
		}
	}

	register(reminderId: string, notePath: string, listName: string): void {
		const existing = this.links.get(reminderId);
		if (existing) {
			this.notePathIndex.delete(existing.notePath);
		}

		const entry: LinkedNoteEntry = {
			reminderId,
			notePath,
			listName,
			createdAt: existing?.createdAt ?? Date.now(),
		};

		this.links.set(reminderId, entry);
		this.notePathIndex.set(notePath, reminderId);
		this.dirty = true;
		Logger.debug(CTX, 'Registered linked pair', { reminderId, notePath, listName });
		this.scheduleSave();
	}

	unregister(reminderId: string): void {
		const entry = this.links.get(reminderId);
		if (!entry) return;

		this.links.delete(reminderId);
		this.notePathIndex.delete(entry.notePath);
		this.dirty = true;
		Logger.debug(CTX, 'Unregistered linked pair', { reminderId, notePath: entry.notePath });
		this.scheduleSave();
	}

	getByReminderId(reminderId: string): LinkedNoteEntry | null {
		return this.links.get(reminderId) ?? null;
	}

	getByNotePath(notePath: string): LinkedNoteEntry | null {
		const reminderId = this.notePathIndex.get(notePath);
		if (!reminderId) return null;
		return this.links.get(reminderId) ?? null;
	}

	updateNotePath(oldPath: string, newPath: string): void {
		const reminderId = this.notePathIndex.get(oldPath);
		if (!reminderId) return;

		const entry = this.links.get(reminderId);
		if (!entry) return;

		this.notePathIndex.delete(oldPath);
		entry.notePath = newPath;
		this.notePathIndex.set(newPath, reminderId);
		this.dirty = true;
		Logger.debug(CTX, 'Updated linked note path', { reminderId, oldPath, newPath });
		this.scheduleSave();
	}

	removeByNotePath(notePath: string): void {
		const reminderId = this.notePathIndex.get(notePath);
		if (!reminderId) return;

		this.links.delete(reminderId);
		this.notePathIndex.delete(notePath);
		this.dirty = true;
		Logger.debug(CTX, 'Removed link for deleted note', { reminderId, notePath });
		this.scheduleSave();
	}

	/**
	 * Remove entries whose note files no longer exist.
	 * Call after load once the vault is fully indexed.
	 */
	validateAndPrune(fileExists: (path: string) => boolean): void {
		const stale: string[] = [];
		for (const [reminderId, entry] of this.links) {
			if (!fileExists(entry.notePath)) {
				stale.push(reminderId);
			}
		}
		if (stale.length === 0) return;

		for (const id of stale) {
			const entry = this.links.get(id);
			if (entry) this.notePathIndex.delete(entry.notePath);
			this.links.delete(id);
		}
		this.dirty = true;
		Logger.debug(CTX, 'Pruned stale registry entries on load', {
			pruned: stale.length,
			remaining: this.links.size,
		});
		this.scheduleSave();
	}

	/** Returns all registered reminder IDs mapped to their note paths (for duplicate detection). */
	getReminderIdToPathMap(): ReadonlyMap<string, string> {
		const map = new Map<string, string>();
		for (const [id, entry] of this.links) {
			map.set(id, entry.notePath);
		}
		return map;
	}

	getAllLinkedReminderIds(): Set<string> {
		return new Set(this.links.keys());
	}

	clear(): void {
		this.links.clear();
		this.notePathIndex.clear();
		this.dirty = false;
	}

	get size(): number {
		return this.links.size;
	}
}
