import type { App } from 'obsidian';
import type { IconWeight } from '../models/shared.models';

/**
 * Maps AppleScript emblem identifiers to SF Symbol names.
 * The SF Symbol name doubles as the SVG filename (without extension)
 * in the plugin's `icons/` folder.
 */
const EMBLEM_TO_ICON: Record<string, string> = {
	'default':       'list.bullet',
	'bookmarks1':    'bookmark.fill',
	'bookmarks2':    'mappin',
	'celebration1':  'gift.fill',
	'celebration2':  'birthday.cake.fill',
	'education1':    'graduationcap.fill',
	'education2':    'backpack.fill',
	'education3':    'pencil.and.ruler.fill',
	'education4':    'document.fill',
	'education5':    'book.fill',
	'finance1':      'tray.full.fill',
	'finance2':      'creditcard.fill',
	'finance3':      'banknote.fill',
	'fitness':       'dumbbell.fill',
	'sport6':        'figure.run',
	'food':          'fork.knife',
	'wine':          'wineglass.fill',
	'health1':       'pills.fill',
	'health2':       'stethoscope.fill',
	'lifestyle1':    'chair.lounge.fill',
	'lifestyle2':    'house.fill',
	'location1':     'building.2.fill',
	'location2':     'building.columns.fill',
	'location3':     'tent.fill',
	'media1':        'tv',
	'media2':        'music.note',
	'media3':        'display',
	'media4':        'gamecontroller.fill',
	'media5':        'headphones',
	'nature1':       'leaf.fill',
	'nature2':       'carrot.fill',
	'people1':       'figure.arms.open',
	'people2':       'figure.2.arms.open',
	'people3':       'figure.2.and.child.holdinghands',
	'pet1':          'pawprint.fill',
	'pet2':          'teddybear.fill',
	'pet3':          'fish.fill',
	'shopping1':     'basket.fill',
	'shopping2':     'cart.fill',
	'shopping3':     'bag.fill',
	'shopping4':     'shippingbox.fill',
	'sport1':        'soccerball.inverse',
	'sport2':        'baseball.fill',
	'sport3':        'basketball.fill',
	'sport4':        'rugbyball.fill',
	'sport5':        'tennis.racket',
	'transport1':    'tram.fill',
	'transport2':    'airplane',
	'transport3':    'sailboat.fill',
	'transport4':    'car.fill',
	'vacation':      'beach.umbrella.fill',
	'weather2':      'sun.max.fill',
	'weather1':      'moon.fill',
	'weather3':      'drop.fill',
	'weather4':      'snowflake',
	'weather5':      'flame.fill',
	'work1':         'briefcase.fill',
	'work2':         'wrench.and.screwdriver.fill',
	'work3':         'scissors',
	'work4':         'compass.drawing',
	'work5':         'curlybraces',
	'concept1':      'lightbulb.fill',
	'concept2':      'bubble.fill',
	'concept3':      'shoeprints.fill',
	'symbol7':       'staroflife.fill',
	'symbol4':       'square.fill',
	'symbol3':       'circle.fill',
	'symbol2':       'triangle.fill',
	'symbol5':       'diamond.fill',
	'symbol6':       'heart.fill',
	'symbol1':       'star.fill',
};

/**
 * AppleScript returns legacy color hex values that don't match the
 * current Reminders UI. This maps old → new.
 */
const COLOR_REMAP: Record<string, string> = {
	'#FF383C': '#ED4B3B',
	'#FF8D28': '#F39730',
	'#FFCC00': '#FACF3B',
	'#83D754': '#58C55C',
	'#5AC8FA': '#79BCFA',
	'#5856D6': '#4F59DB',
	'#FF2D55': '#ED536F',
	'#CB30E0': '#C37DED',
	'#AC7F5E': '#BD9C6F',
	'#5B626A': '#68737B',
	'#D9A69F': '#E0AEA6',
};

const DEFAULT_LIST_COLOR = '#267DF7';

/** In-memory SVG text per resolved icon name (and bold variant); avoids repeated vault reads for list chips. */
const svgCache = new Map<string, string>();

export function remapColor(raw: string | undefined | null): string {
	if (!raw || raw === 'missing value') return DEFAULT_LIST_COLOR;
	const upper = raw.toUpperCase();
	return COLOR_REMAP[upper] ?? raw;
}

export function getIconNameForEmblem(emblem: string | undefined | null): string {
	if (!emblem || emblem === 'missing value') return EMBLEM_TO_ICON['default'];
	return EMBLEM_TO_ICON[emblem] ?? EMBLEM_TO_ICON['default'];
}

export async function loadListIconSvg(
	app: App,
	pluginId: string,
	emblem: string | undefined | null,
	weight: IconWeight = 'regular',
): Promise<string> {
	const baseName = getIconNameForEmblem(emblem);
	const cacheKey = weight === 'bold' ? `${baseName}-bold` : baseName;

	const cached = svgCache.get(cacheKey);
	if (cached) return cached;

	const basePath = `${app.vault.configDir}/plugins/${pluginId}/icons/display/${baseName}.svg`;
	const boldPath = `${app.vault.configDir}/plugins/${pluginId}/icons/display/${baseName}-bold.svg`;

	// Try the requested weight first, then gracefully fall back to regular.
	const primaryPath = weight === 'bold' ? boldPath : basePath;

	try {
		const svg = await app.vault.adapter.read(primaryPath);
		svgCache.set(cacheKey, svg);
		return svg;
	} catch {
		if (weight === 'bold') {
			try {
				const svg = await app.vault.adapter.read(basePath);
				svgCache.set(baseName, svg);
				return svg;
			} catch {
				// fall through to built‑in fallback SVG
			}
		}

		const fallback =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>';
		svgCache.set(cacheKey, fallback);
		return fallback;
	}
}

export function clearIconCache() {
	svgCache.clear();
}
