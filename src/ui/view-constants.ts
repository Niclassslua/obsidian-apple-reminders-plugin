import type { SmartListCounts } from '../models/shared.models';

/** Registered with `addIcon()` from `icons/reminders_icon.png` when using the Apple-style plugin icon. */
export const PLUGIN_APPLE_STYLE_ICON_ID = 'obsidian-apple-reminders-app-style';

export const NARROW_BREAKPOINT = 480;
export const IDLE_THRESHOLD_MS = 4000;
/** Delay (ms) before starting reminder load after workspace layout is ready. */
export const DEFERRED_LOAD_DELAY_MS = 2000;
export const DRAG_HINT_TOOLTIP = 'Drag: with format · ⌥ + Drag: as text';

export interface SmartCardDef {
	key: keyof SmartListCounts;
	label: string;
	icon: string;
	colorClass: string;
}

export const SMART_CARDS: SmartCardDef[] = [
	{ key: 'today', label: 'Today', icon: 'calendar', colorClass: 'ar-smart-blue' },
	{ key: 'scheduled', label: 'Scheduled', icon: 'calendar-range', colorClass: 'ar-smart-red' },
	{ key: 'all', label: 'All', icon: 'inbox', colorClass: 'ar-smart-gray' },
	{ key: 'flagged', label: 'Flagged', icon: 'flag', colorClass: 'ar-smart-orange' },
	{ key: 'completed', label: 'Completed', icon: 'check-circle-2', colorClass: 'ar-smart-gray' },
];
