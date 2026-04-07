export interface ReminderModel {
	id: string
	name: string
	completed: boolean | false
	"due date"?: string
	"allday due date"?: string
	"creation date"?: string
	"modification date"?: string
	"completion date"?: string
	"remind me date"?: string
	priority?: number
	body?: string
	flagged?: boolean
}

export interface ListModel {
	id: string
	name: string
	color?: string
	emblem?: string
	reminderCount?: number
}

export interface SmartListCounts {
	today: number
	scheduled: number
	all: number
	flagged: number
	completed: number
}

export type IconWeight = 'regular' | 'bold';
