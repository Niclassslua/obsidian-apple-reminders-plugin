import { executor } from './apple-integration';
import { AppleReminderSpec, FilterModel, ListModel, ReminderModel } from '../models/shared.models';
import { AppleRemindersPluginSettings, DEFAULT_SETTINGS } from '../ui/settings';
import { match } from 'assert';
import { predicate } from './utilities';



export const RemindersDataService = (function () {
    let logger = console.log;
    let settings: AppleRemindersPluginSettings = DEFAULT_SETTINGS;

    const getAllLists = async () => {
        logger("Getting all lists");
        return await executor(`tell application "Reminders" to return properties of lists`);
    };

    const getList = async (list_name: ListModel["name"]): Promise<ListModel> => {
        logger("Looking for " + list_name)

        // Try to get the list directly (works for regular lists only, not custom smart lists)
        try {
            let ret = <ListModel>await executor(
                `tell application "Reminders"
                    return properties of list list_name
                end tell`,
                { list_name }
            );
            logger("Done", 3000)
            return ret;
        } catch (error) {
            // List doesn't exist or is a custom smart list (not accessible via AppleScript)
            logger("Error: List not found", 3000)
            throw new Error(`List "${list_name}" not found. It may be a custom smart list, which is not accessible via AppleScript.`);
        }
    };
    const getReminders = async (list_name: ListModel["name"], filters: FilterModel[] | undefined): Promise<ReminderModel[]> => {
        logger("Getting reminders in " + list_name)
        let x = await executor(
            `tell application "Reminders"
                set buffer to ((current date) - hours * 1)
                set targetList to list list_name
                tell targetList
                    return properties of reminders whose completion date comes after buffer or completed is false
                end tell
            end tell`,
            { list_name }
        );
        logger("Done", 3000)

        if (!Array.isArray(x)) return [];
        if(filters) {
            x = x.filter((value) => predicate(value, filters, null))
        }
        return <ReminderModel[]>x;
    };
    const getOrCreateReminder = async (list_name: ListModel["name"], reminder_name: ReminderModel["name"]): Promise<ReminderModel> => {
        logger("Looking for " + reminder_name + " in " + list_name + " before attempting to create")
        let ret = <ReminderModel> await executor(`tell application "Reminders"
                                    set targetList to list list_name
                                    tell targetList
                                        try
                                            return properties of reminder reminder_name
                                        on error
                                            set rem to make new reminder
                                            set name of rem to reminder_name
                                            return properties of rem
                                        end try
                                    end tell
                                end tell`,
            { list_name, reminder_name });
        return ret;
    };
    const refreshReminder = (reminderId: ReminderModel["id"]) => { };
    const toggleReminderDoneStatus = async (list_name: ListModel["name"], reminder_name: ReminderModel["name"]): Promise<ReminderModel> => {

        logger("Toggling Reminder: " + reminder_name + " in list " + list_name)
        let ret = <ReminderModel>await executor(`tell application "Reminders"
                                    set targetList to list list_name
                                    tell targetList
                                        set rem to reminder reminder_name
                                        set completed in rem to not completed in rem
                                        return properties of rem
                                    end tell
                                end tell`,
            { list_name, reminder_name });
        logger("Done", 3000);
        return ret;
    };

    return {
        getAllLists,
        getList,
        getReminders,
        getOrCreateReminder,
        refreshReminder,
        toggleReminderDoneStatus,

        setLogger: (func: (arg: any, clearAfter: number | undefined) => void) => {
            logger = (x, clearAfter) => {
                func(x, clearAfter);
                // console.log({ x, clearAfter })
            };
        },

        setSettings: (_settings: AppleRemindersPluginSettings) => {
            settings = _settings;
        },

        fetchData: (spec: AppleReminderSpec, fileName: string | null = null) => {
            let customReminders = spec.reminders? spec.reminders: [];
            // console.log({customReminders});
            
            return Promise.all([
                getList(spec.list),
                getReminders(spec["list"], spec["filters"]),
                Promise.all(customReminders.map(rem => getOrCreateReminder(spec.list, rem)))
            ])
        },

        getSettings: () => settings
    }
})();