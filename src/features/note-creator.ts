import { Notice, TFolder } from 'obsidian';
import type AppleRemindersPlugin from '../main';
import type { DragReminder } from './drag-drop-payload';
import { buildEmbeddedCardBlockFromSource } from './reminder-markdown';
import type { ReminderCardSource } from './reminder-markdown';
import { pickFolder } from '../ui/folder-suggest-modal';
import { Logger } from '../data/logger';

const CTX = 'NoteCreator';

let creationLock = Promise.resolve();

function withCreationLock<T>(fn: () => Promise<T>): Promise<T> {
	let release: () => void;
	const next = new Promise<void>((resolve) => { release = resolve; });
	const prev = creationLock;
	creationLock = next;
	return prev.then(async () => {
		try {
			return await fn();
		} finally {
			release!();
		}
	});
}

export interface CreateLinkedNoteOptions {
	targetFolder?: string;
}

function sanitizeFileName(name: string): string {
	return name
		.replace(/[\\/:*?"<>|]/g, '-')
		.replace(/\s+/g, ' ')
		.trim()
		|| 'Untitled Reminder';
}

async function resolveUniqueFilePath(
	plugin: AppleRemindersPlugin,
	folder: string,
	baseName: string,
): Promise<string> {
	const vault = plugin.app.vault;
	let candidate = `${folder}/${baseName}.md`;
	let suffix = 1;
	while (vault.getAbstractFileByPath(candidate)) {
		candidate = `${folder}/${baseName} ${suffix}.md`;
		suffix++;
	}
	return candidate;
}

export function resolveTargetFolder(
	plugin: AppleRemindersPlugin,
	listName: string,
	explicitFolder?: string,
): string | null {
	if (explicitFolder) return explicitFolder;

	const perList = plugin.settings.linkedNoteFolderByList[listName];
	if (perList) return perList;

	const global = plugin.settings.linkedNoteDefaultFolder;
	if (global) return global;

	return null;
}

function ensureFolderExists(plugin: AppleRemindersPlugin, folderPath: string): TFolder | null {
	const existing = plugin.app.vault.getAbstractFileByPath(folderPath);
	if (existing instanceof TFolder) return existing;
	return null;
}

export function createLinkedNote(
	plugin: AppleRemindersPlugin,
	reminder: DragReminder,
	options?: CreateLinkedNoteOptions,
): Promise<void> {
	return withCreationLock(() => createLinkedNoteInner(plugin, reminder, options));
}

async function createLinkedNoteInner(
	plugin: AppleRemindersPlugin,
	reminder: DragReminder,
	options?: CreateLinkedNoteOptions,
): Promise<void> {
	const registry = plugin.linkRegistry;
	if (!registry) {
		new Notice('Link registry not available.');
		return;
	}

	const existingLink = registry.getByReminderId(reminder.id);
	if (existingLink) {
		const existingFile = plugin.app.vault.getAbstractFileByPath(existingLink.notePath);
		if (existingFile) {
			new Notice('A linked note already exists for this reminder.');
			return;
		}
		registry.unregister(reminder.id);
	}

	let folderPath = resolveTargetFolder(plugin, reminder.listName, options?.targetFolder);

	if (folderPath) {
		const folder = ensureFolderExists(plugin, folderPath);
		if (!folder) {
			try {
				await plugin.app.vault.createFolder(folderPath);
			} catch {
				Logger.debug(CTX, 'Target folder creation failed; falling back to picker', { folderPath });
				folderPath = null;
			}
		}
	}

	if (!folderPath) {
		const chosen = await pickFolder(plugin.app);
		if (!chosen) return;
		folderPath = chosen.path;
	}

	const baseName = sanitizeFileName(reminder.name);
	const filePath = await resolveUniqueFilePath(plugin, folderPath, baseName);

	const cardSource: ReminderCardSource = {
		id: reminder.id,
		style: (plugin.settings.embeddedCardStyle === 'apple' ? 'apple' : 'markdown'),
		displayMode: plugin.settings.linkedNoteDisplayMode,
		title: reminder.name,
		listName: reminder.listName,
		dueDate: reminder.dueDate,
		priority: reminder.priority,
		notes: reminder.body,
	};

	const headerBlock = buildEmbeddedCardBlockFromSource(cardSource);
	const content = `${headerBlock}\n\n`;

	try {
		const file = await plugin.app.vault.create(filePath, content);
		registry.register(reminder.id, file.path, reminder.listName);

		const leaf = plugin.app.workspace.getLeaf('tab');
		await leaf.openFile(file);

		new Notice(`Linked note created: ${baseName}`);
		Logger.debug(CTX, 'Created linked note', {
			reminderId: reminder.id,
			filePath: file.path,
			listName: reminder.listName,
		});
	} catch (error) {
		Logger.error(CTX, 'Failed to create linked note', error);
		new Notice(`Failed to create note: ${(error as Error)?.message ?? 'Unknown error'}`);
	}
}
