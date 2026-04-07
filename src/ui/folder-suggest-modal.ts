import { App, FuzzySuggestModal, TFolder } from 'obsidian';

export class FolderSuggestModal extends FuzzySuggestModal<TFolder> {
	private readonly onChoose: (folder: TFolder) => void;

	constructor(app: App, onChoose: (folder: TFolder) => void) {
		super(app);
		this.onChoose = onChoose;
		this.setPlaceholder('Choose a folder for the linked note…');
	}

	getItems(): TFolder[] {
		const folders: TFolder[] = [];
		const root = this.app.vault.getRoot();
		this.collectFolders(root, folders);
		return folders;
	}

	private collectFolders(folder: TFolder, out: TFolder[]): void {
		out.push(folder);
		for (const child of folder.children) {
			if (child instanceof TFolder) {
				this.collectFolders(child, out);
			}
		}
	}

	getItemText(folder: TFolder): string {
		return folder.path || '/';
	}

	onChooseItem(folder: TFolder): void {
		this.onChoose(folder);
	}
}

export function pickFolder(app: App): Promise<TFolder | null> {
	return new Promise((resolve) => {
		let resolved = false;
		const modal = new FolderSuggestModal(app, (folder) => {
			resolved = true;
			resolve(folder);
		});
		modal.open();
		const origClose = modal.close.bind(modal);
		modal.close = () => {
			origClose();
			if (!resolved) resolve(null);
		};
	});
}
