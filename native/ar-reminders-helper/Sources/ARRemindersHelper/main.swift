import Foundation
import EventKit
import AppKit

struct ListModel: Codable {
    let id: String
    let name: String
    let color: String?
    let emblem: String?
    let reminderCount: Int?
}

struct ReminderModel: Codable {
    let id: String
    let name: String
    let completed: Bool
    let dueDate: String?
    let allDayDueDate: String?
    let creationDate: String?
    let modificationDate: String?
    let completionDate: String?
    let remindMeDate: String?
    let priority: Int?
    let body: String?
    let flagged: Bool?
}

struct SmartListCounts: Codable {
    let today: Int
    let scheduled: Int
    let all: Int
    let flagged: Int
    let completed: Int
}

struct ReminderStateModel: Codable {
    let id: String
    let name: String
    let completed: Bool
    let dueDate: String?
    let priority: Int?
    let body: String?
    let listName: String?
    let missing: Bool?
}

struct SetCompletedResult: Codable {
    let ok: Bool
    let id: String
    let name: String?
    let completed: Bool?
    let dueDate: String?
    let priority: Int?
    let body: String?
    let listName: String?
    let missing: Bool?
}

enum Command: String {
    case lists
    case listCounts = "list-counts"
    case smartCounts = "smart-counts"
    case reminders
    case toggle
    case states
    case setCompleted = "set-completed"
}

let isoFormatter: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
}()

func encodeDate(_ date: Date?) -> String? {
    guard let d = date else { return nil }
    return isoFormatter.string(from: d)
}

func ekStore() throws -> EKEventStore {
    let store = EKEventStore()
    let semaphore = DispatchSemaphore(value: 0)
    var authError: Error?

    store.requestAccess(to: .reminder) { granted, error in
        if !granted {
            authError = error ?? NSError(domain: "ARRemindersHelper", code: 1, userInfo: [NSLocalizedDescriptionKey: "Reminders access not granted"])
        }
        semaphore.signal()
    }
    semaphore.wait()

    if let error = authError {
        throw error
    }
    return store
}

func cmdLists(store: EKEventStore) throws {
    let calendars = store.calendars(for: .reminder)
    let models: [ListModel] = calendars.map { cal in
        let colorHex: String?
        if let cgColor = cal.cgColor {
            let color = NSColor(cgColor: cgColor) ?? .labelColor
            if let rgb = color.usingColorSpace(.deviceRGB) {
                let r = Int(rgb.redComponent * 255.0)
                let g = Int(rgb.greenComponent * 255.0)
                let b = Int(rgb.blueComponent * 255.0)
                colorHex = String(format: "#%02X%02X%02X", r, g, b)
            } else {
                colorHex = nil
            }
        } else {
            colorHex = nil
        }

        return ListModel(
            id: cal.calendarIdentifier,
            name: cal.title,
            color: colorHex,
            emblem: nil,
            reminderCount: nil
        )
    }

    let data = try JSONEncoder().encode(models)
    FileHandle.standardOutput.write(data)
}

func cmdListCounts(store: EKEventStore) throws {
    let calendars = store.calendars(for: .reminder)
    var result: [String: Int] = [:]

    for cal in calendars {
        let predicate = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: [cal])
        let semaphore = DispatchSemaphore(value: 0)
        var count = 0

        store.fetchReminders(matching: predicate) { reminders in
            count = reminders?.count ?? 0
            semaphore.signal()
        }
        semaphore.wait()
        result[cal.title] = count
    }

    let data = try JSONEncoder().encode(result)
    FileHandle.standardOutput.write(data)
}

func cmdSmartCounts(store: EKEventStore) throws {
    let calendars = store.calendars(for: .reminder)
    let now = Date()
    let calendar = Calendar.current
    let startOfDay = calendar.startOfDay(for: now)
    guard let endOfDay = calendar.date(byAdding: .day, value: 1, to: startOfDay) else {
        throw NSError(domain: "ARRemindersHelper", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to compute end of day"])
    }

    func fetch(_ predicate: NSPredicate) -> [EKReminder] {
        let semaphore = DispatchSemaphore(value: 0)
        var result: [EKReminder] = []
        store.fetchReminders(matching: predicate) { reminders in
            result = reminders ?? []
            semaphore.signal()
        }
        semaphore.wait()
        return result
    }

    let allIncomplete = fetch(store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: calendars))
    let completed = fetch(store.predicateForCompletedReminders(withCompletionDateStarting: nil, ending: nil, calendars: calendars))
    let scheduled = allIncomplete.filter { $0.dueDateComponents?.date != nil }
    let flagged = allIncomplete.filter { $0.priority == 1 }
    let today = allIncomplete.filter {
        guard let date = $0.dueDateComponents?.date else { return false }
        return (date >= startOfDay && date < endOfDay)
    }

    let model = SmartListCounts(
        today: today.count,
        scheduled: scheduled.count,
        all: allIncomplete.count,
        flagged: flagged.count,
        completed: completed.count
    )

    let data = try JSONEncoder().encode(model)
    FileHandle.standardOutput.write(data)
}

func cmdReminders(store: EKEventStore, listNameOrId: String) throws {
    let calendars = store.calendars(for: .reminder)
    let calendar = calendars.first { $0.calendarIdentifier == listNameOrId || $0.title == listNameOrId }
    guard let cal = calendar else {
        throw NSError(domain: "ARRemindersHelper", code: 3, userInfo: [NSLocalizedDescriptionKey: "List not found"])
    }

    let predicate = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: [cal])
    let semaphore = DispatchSemaphore(value: 0)
    var reminders: [EKReminder] = []

    store.fetchReminders(matching: predicate) { result in
        reminders = result ?? []
        semaphore.signal()
    }
    semaphore.wait()

    let models: [ReminderModel] = reminders.map { r in
        ReminderModel(
            id: r.calendarItemIdentifier,
            name: r.title ?? "",
            completed: r.isCompleted,
            dueDate: encodeDate(r.dueDateComponents?.date),
            allDayDueDate: nil,
            creationDate: encodeDate(r.creationDate),
            modificationDate: encodeDate(r.lastModifiedDate),
            completionDate: encodeDate(r.completionDate),
            remindMeDate: encodeDate(r.alarms?.first?.absoluteDate),
            priority: r.priority == 0 ? nil : r.priority,
            body: r.notes,
            flagged: r.priority == 1
        )
    }

    let data = try JSONEncoder().encode(models)
    FileHandle.standardOutput.write(data)
}

func fetchAllReminders(store: EKEventStore) -> [EKReminder] {
    let calendars = store.calendars(for: .reminder)
    let predicate = store.predicateForReminders(in: calendars)
    let semaphore = DispatchSemaphore(value: 0)
    var reminders: [EKReminder] = []
    store.fetchReminders(matching: predicate) { result in
        reminders = result ?? []
        semaphore.signal()
    }
    semaphore.wait()
    return reminders
}

func reminderMatchesIdentifier(_ reminder: EKReminder, id: String) -> Bool {
    if reminder.calendarItemIdentifier == id {
        return true
    }
    if let external = reminder.calendarItemExternalIdentifier, external == id {
        return true
    }
    return false
}

func buildReminderState(_ reminder: EKReminder, requestedId: String? = nil) -> ReminderStateModel {
    ReminderStateModel(
        id: requestedId ?? reminder.calendarItemIdentifier,
        name: reminder.title ?? "",
        completed: reminder.isCompleted,
        dueDate: encodeDate(reminder.dueDateComponents?.date),
        priority: reminder.priority == 0 ? nil : reminder.priority,
        body: reminder.notes,
        listName: reminder.calendar.title,
        missing: nil
    )
}

func cmdStates(store: EKEventStore, ids: [String]) throws {
    let wanted = ids.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    if wanted.isEmpty {
        let data = try JSONEncoder().encode([ReminderStateModel]())
        FileHandle.standardOutput.write(data)
        return
    }

    let reminders = fetchAllReminders(store: store)
    var out: [ReminderStateModel] = []
    out.reserveCapacity(wanted.count)

    for wantedId in wanted {
        if let reminder = reminders.first(where: { reminderMatchesIdentifier($0, id: wantedId) }) {
            out.append(buildReminderState(reminder, requestedId: wantedId))
        } else {
            out.append(
                ReminderStateModel(
                    id: wantedId,
                    name: "",
                    completed: false,
                    dueDate: nil,
                    priority: nil,
                    body: nil,
                    listName: nil,
                    missing: true
                )
            )
        }
    }

    let data = try JSONEncoder().encode(out)
    FileHandle.standardOutput.write(data)
}

func cmdSetCompleted(store: EKEventStore, id: String, completed: Bool) throws {
    let reminders = fetchAllReminders(store: store)
    guard let reminder = reminders.first(where: { reminderMatchesIdentifier($0, id: id) }) else {
        let result = SetCompletedResult(
            ok: false,
            id: id,
            name: nil,
            completed: nil,
            dueDate: nil,
            priority: nil,
            body: nil,
            listName: nil,
            missing: true
        )
        let data = try JSONEncoder().encode(result)
        FileHandle.standardOutput.write(data)
        return
    }

    if reminder.isCompleted != completed {
        reminder.isCompleted = completed
        try store.save(reminder, commit: true)
    }

    let result = SetCompletedResult(
        ok: true,
        id: id,
        name: reminder.title ?? "",
        completed: reminder.isCompleted,
        dueDate: encodeDate(reminder.dueDateComponents?.date),
        priority: reminder.priority == 0 ? nil : reminder.priority,
        body: reminder.notes,
        listName: reminder.calendar.title,
        missing: nil
    )

    let data = try JSONEncoder().encode(result)
    FileHandle.standardOutput.write(data)
}

func cmdToggle(store: EKEventStore, listNameOrId: String, reminderNameOrId: String) throws {
    let calendars = store.calendars(for: .reminder)
    let calendar = calendars.first { $0.calendarIdentifier == listNameOrId || $0.title == listNameOrId }
    guard let cal = calendar else {
        throw NSError(domain: "ARRemindersHelper", code: 4, userInfo: [NSLocalizedDescriptionKey: "List not found"])
    }

    let predicate = store.predicateForReminders(in: [cal])
    let semaphore = DispatchSemaphore(value: 0)
    var reminders: [EKReminder] = []

    store.fetchReminders(matching: predicate) { result in
        reminders = result ?? []
        semaphore.signal()
    }
    semaphore.wait()

    guard let reminder = reminders.first(where: { $0.calendarItemIdentifier == reminderNameOrId || $0.title == reminderNameOrId }) else {
        throw NSError(domain: "ARRemindersHelper", code: 5, userInfo: [NSLocalizedDescriptionKey: "Reminder not found"])
    }

    reminder.isCompleted.toggle()
    try store.save(reminder, commit: true)

    let model = ReminderModel(
        id: reminder.calendarItemIdentifier,
        name: reminder.title ?? "",
        completed: reminder.isCompleted,
        dueDate: encodeDate(reminder.dueDateComponents?.date),
        allDayDueDate: nil,
        creationDate: encodeDate(reminder.creationDate),
        modificationDate: encodeDate(reminder.lastModifiedDate),
        completionDate: encodeDate(reminder.completionDate),
        remindMeDate: encodeDate(reminder.alarms?.first?.absoluteDate),
        priority: reminder.priority == 0 ? nil : reminder.priority,
        body: reminder.notes,
        flagged: reminder.priority == 1
    )

    let data = try JSONEncoder().encode(model)
    FileHandle.standardOutput.write(data)
}

func main() {
    let args = CommandLine.arguments.dropFirst()
    guard let cmdRaw = args.first, let cmd = Command(rawValue: cmdRaw) else {
        fputs("Usage: ar-reminders-helper <lists|list-counts|smart-counts|reminders|toggle|states|set-completed> [...options]\n", stderr)
        exit(1)
    }

    do {
        let store = try ekStore()

        switch cmd {
        case .lists:
            try cmdLists(store: store)
        case .listCounts:
            try cmdListCounts(store: store)
        case .smartCounts:
            try cmdSmartCounts(store: store)
        case .reminders:
            let listFlag = args.firstIndex(of: "--list").map { args.index(after: $0) } ?? args.firstIndex(of: "-l").map { args.index(after: $0) }
            guard let listIdx = listFlag, listIdx < args.endIndex else {
                fputs("Usage: ar-reminders-helper reminders --list <name|id>\n", stderr)
                exit(1)
            }
            try cmdReminders(store: store, listNameOrId: String(args[listIdx]))
        case .toggle:
            let toggleListIdx = args.firstIndex(of: "--list").map { args.index(after: $0) }
            let reminderIdx = args.firstIndex(of: "--reminder").map { args.index(after: $0) }
            guard let lidx = toggleListIdx, lidx < args.endIndex,
                  let ridx = reminderIdx, ridx < args.endIndex else {
                fputs("Usage: ar-reminders-helper toggle --list <name|id> --reminder <name|id>\n", stderr)
                exit(1)
            }
            try cmdToggle(store: store, listNameOrId: String(args[lidx]), reminderNameOrId: String(args[ridx]))
        case .states:
            let idsIdx = args.firstIndex(of: "--ids").map { args.index(after: $0) }
            guard let iidx = idsIdx, iidx < args.endIndex else {
                fputs("Usage: ar-reminders-helper states --ids <id1,id2,...>\n", stderr)
                exit(1)
            }
            let ids = String(args[iidx]).split(separator: ",").map { String($0) }
            try cmdStates(store: store, ids: ids)
        case .setCompleted:
            let idIdx = args.firstIndex(of: "--id").map { args.index(after: $0) }
            let completedIdx = args.firstIndex(of: "--completed").map { args.index(after: $0) }
            guard let iidx = idIdx, iidx < args.endIndex,
                  let cidx = completedIdx, cidx < args.endIndex else {
                fputs("Usage: ar-reminders-helper set-completed --id <id> --completed <true|false>\n", stderr)
                exit(1)
            }
            let id = String(args[iidx])
            let completedRaw = String(args[cidx]).lowercased()
            guard completedRaw == "true" || completedRaw == "false" else {
                fputs("Usage: --completed must be true or false\n", stderr)
                exit(1)
            }
            try cmdSetCompleted(store: store, id: id, completed: completedRaw == "true")
        }
    } catch {
        let nsError = error as NSError
        let payload: [String: Any] = [
            "error": nsError.localizedDescription,
            "code": nsError.code,
            "domain": nsError.domain,
        ]
        if let data = try? JSONSerialization.data(withJSONObject: payload, options: []) {
            FileHandle.standardOutput.write(data)
        } else {
            fputs("Error: \(nsError.localizedDescription)\n", stderr)
        }
        exit(1)
    }
}

main()
