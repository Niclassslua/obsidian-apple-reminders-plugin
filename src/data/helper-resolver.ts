import { existsSync, statSync, unlinkSync, chmodSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { Logger } from './logger';

const CTX = 'HelperResolver';

const PLUGIN_HELPER_RELATIVE = join('bin', 'ar-reminders-helper');
const GLOBAL_HELPER_DIR = join('Library', 'Application Support', 'obsidian-apple-reminders-plugin');
const GLOBAL_HELPER_BINARY = 'ar-reminders-helper';

export type HelperLocation = 'plugin' | 'global';

export interface ResolveHelperResult {
	path: string | null;
	location: HelperLocation | null;
	executable: boolean;
	error: string | null;
}

function checkCandidate(path: string): { exists: boolean; isFile: boolean; executable: boolean } {
	try {
		if (!existsSync(path)) return { exists: false, isFile: false, executable: false };
		const stats = statSync(path);
		if (!stats.isFile()) return { exists: true, isFile: false, executable: false };
		const executable = (stats.mode & 0o111) !== 0;
		return { exists: true, isFile: true, executable };
	} catch {
		return { exists: false, isFile: false, executable: false };
	}
}

export function getPluginHelperPath(pluginDir: string): string {
	return join(pluginDir, PLUGIN_HELPER_RELATIVE);
}

export function getGlobalHelperPath(): string {
	return join(homedir(), GLOBAL_HELPER_DIR, GLOBAL_HELPER_BINARY);
}

export function resolveHelper(pluginDir: string): ResolveHelperResult {
	if (process.platform !== 'darwin') {
		return { path: null, location: null, executable: false, error: 'Native helper is only available on macOS' };
	}

	const pluginPath = getPluginHelperPath(pluginDir);
	const globalPath = getGlobalHelperPath();
	const candidates: { location: HelperLocation; path: string }[] = [
		{ location: 'plugin', path: pluginPath },
		{ location: 'global', path: globalPath },
	];

	for (const c of candidates) {
		const check = checkCandidate(c.path);
		if (!check.exists) {
			Logger.debug(CTX, `Helper candidate not found: ${c.location}`, { path: c.path });
			continue;
		}
		if (!check.isFile) {
			Logger.debug(CTX, `Helper candidate is not a file: ${c.location}`, { path: c.path });
			continue;
		}
		if (!check.executable) {
			Logger.debug(CTX, `Helper candidate not executable: ${c.location} — attempting chmod`, { path: c.path });
			try {
				chmodSync(c.path, 0o755);
				const recheck = checkCandidate(c.path);
				if (recheck.executable) {
					Logger.info(CTX, `Fixed permissions on helper: ${c.location} (${c.path})`);
					return { path: c.path, location: c.location, executable: true, error: null };
				}
			} catch (err) {
				Logger.debug(CTX, `chmod failed for helper: ${c.location}`, { path: c.path, err });
			}
			return { path: c.path, location: c.location, executable: false, error: 'Helper file is not executable' };
		}
		return { path: c.path, location: c.location, executable: true, error: null };
	}

	return {
		path: null,
		location: null,
		executable: false,
		error: `Helper binary not found. Searched:\n  1) ${pluginPath}\n  2) ${globalPath}`,
	};
}

export function removeHelper(location: HelperLocation, pluginDir: string): { success: boolean; error: string | null } {
	const targetPath = location === 'plugin' ? getPluginHelperPath(pluginDir) : getGlobalHelperPath();
	try {
		if (!existsSync(targetPath)) {
			return { success: false, error: 'Helper file not found at this location.' };
		}
		unlinkSync(targetPath);
		Logger.info(CTX, `Removed native helper from ${location} location (${targetPath})`);
		return { success: true, error: null };
	} catch (err) {
		const msg = String((err as Error)?.message ?? err);
		Logger.error(CTX, `Failed to remove native helper from ${location}`, { path: targetPath, err });
		return { success: false, error: msg };
	}
}
