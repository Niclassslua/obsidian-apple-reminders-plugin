import type { ListModel, ReminderModel, SmartListCounts } from '../models/shared.models';
import type { AppleRemindersPluginSettings } from '../models/settings.types';

export interface ReminderStateModel {
	id: string;
	name: string;
	completed: boolean;
	dueDate?: string;
	priority?: number;
	body?: string;
	listName?: string;
}

export interface RemindersBackend {
	getAllLists(): Promise<ListModel[]>;
	getListsWithCountsAndSmart(): Promise<{
		lists: ListModel[];
		listCounts: Record<string, number>;
		smart: SmartListCounts;
	}>;
	getListCounts(): Promise<Record<string, number>>;
	getSmartListCounts(): Promise<SmartListCounts>;
	getReminders(listName: string): Promise<ReminderModel[]>;
	toggleReminderDoneStatus(listName: string, reminderName: string): Promise<ReminderModel>;
	getReminderStatesByIds?(ids: string[]): Promise<Record<string, ReminderStateModel | null>>;
	setReminderCompletedById?(id: string, completed: boolean): Promise<ReminderStateModel | null>;

	// Optional hook to let backend react to settings changes
	setSettings?(settings: AppleRemindersPluginSettings): void;
}
