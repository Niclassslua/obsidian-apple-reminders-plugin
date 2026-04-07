import { setIcon, setTooltip } from 'obsidian';
import type { ListModel, SmartListCounts } from '../models/shared.models';
import { remapColor } from '../data/list-appearance';
import type { ListRefreshMode, StartupLoadMode } from '../models/settings.types';
import { DRAG_HINT_TOOLTIP, SMART_CARDS } from './view-constants';
import type AppleRemindersPlugin from '../main';

export interface SidebarContext {
	plugin: AppleRemindersPlugin;
	app: { vault: { adapter: unknown } };
	lists: ListModel[];
	currentListName: string | null;
	smartCounts: SmartListCounts;
	listRowEls: Map<string, HTMLElement>;
	listSyncIndicatorEls: Map<string, HTMLElement>;
	smartCardEls: Map<string, HTMLElement>;
	refreshBtnEl: HTMLElement | null;
	/** Set by buildSidebar so renderListRows can find .ar-lists-scroll */
	sidebarEl?: HTMLElement | null;
	onListSelected: (name: string) => void;
	onListDragStart: (evt: DragEvent, list: ListModel) => void;
	onRefresh: () => Promise<void>;
	isSyncing: (listName: string) => boolean;
	shouldShowListCounts: () => boolean;
	shouldShowZeroCounts: () => boolean;
	getListRefreshMode: () => ListRefreshMode;
	getStartupLoadMode: () => StartupLoadMode;
	hasCompletedInitialLoad: boolean;
	beginInitialLoad: () => Promise<void>;
	setListIcon: (el: HTMLElement, emblem: string | undefined) => Promise<void>;
}

export function buildSidebar(parentEl: HTMLElement, ctx: SidebarContext): HTMLElement {
	const sidebarEl = parentEl.createDiv({ cls: 'ar-apple-sidebar' });
	ctx.sidebarEl = sidebarEl;

	const smartGrid = sidebarEl.createDiv({ cls: 'ar-smart-grid' });
	for (const def of SMART_CARDS) {
		const card = smartGrid.createDiv({ cls: `ar-smart-card ${def.colorClass}` });
		const topRow = card.createDiv({ cls: 'ar-smart-card-top' });
		const iconCircle = topRow.createDiv({ cls: 'ar-smart-icon-circle' });
		const iconEl = iconCircle.createSpan();
		setIcon(iconEl, def.icon);
		const countEl = topRow.createSpan({ cls: 'ar-smart-count' });
		countEl.setText('–');
		ctx.smartCardEls.set(def.key, countEl);
		card.createDiv({ cls: 'ar-smart-label', text: def.label });
	}

	const listsHeader = sidebarEl.createDiv({ cls: 'ar-lists-header' });
	listsHeader.createSpan({ text: 'My Lists' });
	const refreshBtnEl = listsHeader.createDiv({ cls: 'ar-refresh-btn' });
	refreshBtnEl.setAttr('title', 'Refresh all lists');
	const refreshIcon = refreshBtnEl.createSpan();
	setIcon(refreshIcon, 'refresh-cw');
	refreshBtnEl.addEventListener('click', () => void ctx.onRefresh());
	ctx.refreshBtnEl = refreshBtnEl;
	sidebarEl.createDiv({ cls: 'ar-lists-scroll' });
	return sidebarEl;
}

export function renderListRows(ctx: SidebarContext): void {
	const scrollEl = ctx.sidebarEl?.querySelector('.ar-lists-scroll') as HTMLElement | null;
	if (!scrollEl) return;
	scrollEl.empty();
	ctx.listRowEls.clear();
	ctx.listSyncIndicatorEls.clear();

	const showCounts = ctx.shouldShowListCounts();
	const showZero = ctx.shouldShowZeroCounts();

	for (const list of ctx.lists) {
		const row = scrollEl.createDiv({ cls: 'ar-list-row' });
		if (list.name === ctx.currentListName) row.addClass('ar-active');
		row.draggable = true;
		setTooltip(row, DRAG_HINT_TOOLTIP);

		const color = remapColor(list.color);
		const iconWrap = row.createDiv({ cls: 'ar-list-icon' });
		iconWrap.style.backgroundColor = color;
		void ctx.setListIcon(iconWrap, list.emblem);

		row.createSpan({ cls: 'ar-list-name', text: list.name });

		const rightGroup = row.createDiv({ cls: 'ar-list-right' });
		const syncIndicator = rightGroup.createDiv({ cls: 'ar-list-sync-indicator' });
		syncIndicator.createDiv({ cls: 'ar-mini-spinner' });
		ctx.listSyncIndicatorEls.set(list.name, syncIndicator);

		if (showCounts) {
			const countBadge = rightGroup.createSpan({ cls: 'ar-list-count' });
			const count = list.reminderCount ?? 0;
			if (count > 0 || showZero) countBadge.setText(String(count));
			else countBadge.setText('');
		}

		row.addEventListener('click', () => ctx.onListSelected(list.name));
		row.addEventListener('dragstart', (evt) => ctx.onListDragStart(evt as DragEvent, list));
		ctx.listRowEls.set(list.name, row);

		if (ctx.isSyncing(list.name)) syncIndicator.addClass('ar-syncing-active');
	}
}

export function applyLazyEmblems(ctx: SidebarContext, emblems: Record<string, string>): void {
	for (const list of ctx.lists) {
		const emblem = emblems[list.id] ?? emblems[list.name];
		if (!emblem) continue;
		list.emblem = emblem;
		const row = ctx.listRowEls.get(list.name);
		if (!row) continue;
		const iconWrap = row.querySelector('.ar-list-icon');
		if (iconWrap instanceof HTMLElement) {
			iconWrap.style.transition = 'opacity 0.2s ease';
			iconWrap.style.opacity = '0';
			void ctx.setListIcon(iconWrap, emblem).then(() => {
				iconWrap.style.opacity = '1';
			});
		}
	}
}

export function applyListCounts(ctx: SidebarContext, counts: Record<string, number>): void {
	const showCounts = ctx.shouldShowListCounts();
	const showZero = ctx.shouldShowZeroCounts();
	for (const list of ctx.lists) {
		const c = counts[list.name];
		if (c != null) {
			list.reminderCount = c;
			const rowEl = ctx.listRowEls.get(list.name);
			const badge = rowEl?.querySelector('.ar-list-count') as HTMLElement | null;
			if (badge && showCounts) {
				if (c > 0 || showZero) badge.setText(String(c));
				else badge.setText('');
			}
		}
	}
}

export function updateSmartCounts(ctx: SidebarContext): void {
	for (const def of SMART_CARDS) {
		const el = ctx.smartCardEls.get(def.key);
		if (el) el.setText(String(ctx.smartCounts[def.key]));
	}
}
