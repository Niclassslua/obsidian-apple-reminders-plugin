import applescript from "node-osascript";
import { Logger } from "./logger";
import { PerfTracer } from "./perf-tracer";

const TIMEOUT_MS = 30_000;
const CTX = 'AppleScript';
const PROFILE_CTX = 'AppleScriptProfile';

export interface ExecutorOptions {
	/** Caller-defined label for profiling (e.g. 'getAllLists', 'fetchListEmblems'). */
	operation?: string;
}

function estimateResultSize(res: unknown): { itemCount?: number; sizeBytes: number } {
	let sizeBytes = 0;
	let itemCount: number | undefined;
	try {
		if (Array.isArray(res)) {
			itemCount = res.length;
			sizeBytes = JSON.stringify(res).length;
		} else if (res !== null && typeof res === 'object') {
			const keys = Object.keys(res as object);
			if (keys.length) itemCount = keys.length;
			sizeBytes = JSON.stringify(res).length;
		} else {
			sizeBytes = String(res).length;
		}
	} catch {
		sizeBytes = 0;
	}
	return { itemCount, sizeBytes };
}

export const executor = async (
	script: string,
	variables: { [key: string]: any } | null = null,
	options: ExecutorOptions = {},
): Promise<unknown> => {
	const { operation = 'unknown' } = options;
	const scriptPreview = script.replace(/\s+/g, ' ').trim().slice(0, 120);
	const scriptLines = script.split(/\r?\n/).length;
	const scriptBytes = new TextEncoder().encode(script).length;
	const variableKeys = variables ? Object.keys(variables) : [];

	Logger.debug(CTX, `Preparing to execute script: "${scriptPreview}${script.length > 120 ? '…' : ''}"`);

	if (variables) {
		Logger.debug(CTX, 'Script variables:', variables);
	}

	// ---- Detailed profile: START ----
	const tStart = performance.now();
	Logger.debug(PROFILE_CTX, 'START', {
		operation,
		scriptBytes,
		scriptLines,
		scriptPreview: scriptPreview + (script.length > 120 ? '…' : ''),
		variableKeys: variableKeys.length ? variableKeys : undefined,
		timeoutMs: TIMEOUT_MS,
	});

	return PerfTracer.measureAsync(
		{
			context: CTX,
			name: 'executor',
			category: 'appleScript',
			meta: {
				operation,
				scriptPreview,
				scriptBytes,
				scriptLines,
				hasVariables: variableKeys.length > 0,
				timeoutMs: TIMEOUT_MS,
			},
		},
		async () => {
			return await new Promise((resolve, reject) => {
				let settled = false;
				const doResolve = (value: unknown) => {
					if (settled) return;
					settled = true;
					resolve(value);
				};
				const doReject = (reason: unknown) => {
					if (settled) return;
					settled = true;
					reject(reason);
				};

				Logger.debug(CTX, 'Spawning osascript child process…');

				const tBeforeSpawn = performance.now();
				let childProcess: ReturnType<typeof applescript.execute>;
				try {
					childProcess = applescript.execute(script, variables, (err: any, res: any, raw: any) => {
						if (settled) return;
						const tCallback = performance.now();
						const spawnOverheadMs = (tBeforeSpawn - tStart).toFixed(2);
						const processRunMs = (tCallback - tBeforeSpawn).toFixed(2);
						const totalMs = (tCallback - tStart).toFixed(2);

						// ---- Detailed profile: SPAWN (logged when process was started) ----
						Logger.debug(PROFILE_CTX, 'SPAWN', {
							operation,
							spawnOverheadMs: tBeforeSpawn - tStart,
							note: 'Time from start until execute() returned (process started).',
						});

						if (err) {
							Logger.error(CTX, `Script FAILED after ${totalMs}ms`, err);
							Logger.debug(CTX, 'Failed script raw output:', raw);
							Logger.debug(PROFILE_CTX, 'END (error)', {
								operation,
								spawnOverheadMs: Number(spawnOverheadMs),
								processRunMs: Number(processRunMs),
								totalMs: Number(totalMs),
								success: false,
								error: String(err?.message ?? err),
							});
							Logger.debug(
								PROFILE_CTX,
								`SUMMARY operation=${operation} totalMs=${totalMs} processRunMs=${processRunMs} spawnOverheadMs=${spawnOverheadMs} success=false error=${String(err?.message ?? err).slice(0, 80)}`,
							);
							doReject(err);
							return;
						}

						const { itemCount, sizeBytes } = estimateResultSize(res);
						Logger.debug(CTX, `Script completed successfully in ${totalMs}ms`);
						Logger.debug(CTX, 'Result type:', typeof res);
						if (Array.isArray(res)) {
							Logger.debug(CTX, `Result is array with ${res.length} item(s)`);
						} else if (res && typeof res === 'object') {
							Logger.debug(CTX, 'Result keys:', Object.keys(res));
						}
						Logger.debug(CTX, 'Result value:', res);

						// ---- Detailed profile: END (success) ----
						const profileOk = {
							operation,
							spawnOverheadMs: Number(spawnOverheadMs),
							processRunMs: Number(processRunMs),
							totalMs: Number(totalMs),
							success: true,
							resultItemCount: itemCount,
							resultSizeBytes: sizeBytes,
							note: 'processRunMs = time osascript/Reminders was running.',
						};
						Logger.debug(PROFILE_CTX, 'END (ok)', profileOk);
						Logger.debug(
							PROFILE_CTX,
							`SUMMARY operation=${operation} totalMs=${totalMs} processRunMs=${processRunMs} spawnOverheadMs=${spawnOverheadMs} resultItems=${itemCount ?? 'n/a'} resultBytes=${sizeBytes}`,
						);
						doResolve(res);
					});
				} catch (spawnErr) {
					const tCatch = performance.now();
					Logger.debug(PROFILE_CTX, 'END (spawn error)', {
						operation,
						spawnOverheadMs: tBeforeSpawn - tStart,
						totalMs: tCatch - tStart,
						success: false,
						error: String((spawnErr as Error)?.message ?? spawnErr),
					});
					doReject(spawnErr);
					return;
				}

				const tAfterSpawn = performance.now();
				Logger.debug(CTX, `Child process spawned (PID: ${childProcess.pid ?? 'unknown'}), timeout set to ${TIMEOUT_MS}ms`);
				Logger.debug(PROFILE_CTX, 'SPAWN returned', {
					operation,
					timeToSpawnReturnMs: (tAfterSpawn - tBeforeSpawn).toFixed(2),
					pid: childProcess.pid,
				});

				setTimeout(() => {
					if (settled) return;
					settled = true;
					const elapsed = (performance.now() - tStart).toFixed(1);
					Logger.error(CTX, `Script TIMED OUT after ${elapsed}ms — killing child process`);
					Logger.debug(CTX, `Timed-out script: "${scriptPreview}"`);
					Logger.debug(PROFILE_CTX, 'END (timeout)', {
						operation,
						totalMs: elapsed,
						success: false,
						error: 'Apple Script timed out',
					});
					Logger.debug(PROFILE_CTX, `SUMMARY operation=${operation} totalMs=${elapsed} success=false error=timeout`);
					if ((childProcess as any).stdin) (childProcess as any).stdin.pause();
					childProcess.kill();
					reject("Apple Script timed out");
				}, TIMEOUT_MS);
			});
		},
	);
};

