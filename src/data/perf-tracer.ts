import { Logger } from "./logger";

export type PerfCategory = "appleScript" | "data" | "ui" | "other";
export type PerfStatus = "ok" | "error" | "cancelled";

interface PerfInteractionOptions {
	context: string;
	name: string;
	category?: PerfCategory;
	meta?: Record<string, unknown>;
}

interface PerfStepRecord {
	name: string;
	category: PerfCategory;
	start: number;
	end: number;
	durationMs: number;
	severity: "ok" | "slow" | "very-slow";
}

interface PerfInteraction {
	step<T>(name: string, category: PerfCategory | undefined, fn: () => T | Promise<T>): Promise<T>;
	markStep(name: string, category: PerfCategory, start: number, end: number): void;
	addMeta(meta: Record<string, unknown>): void;
	end(status?: PerfStatus): void;
}

const PerfTracer = (() => {
	let enabled = false;

	const THRESHOLDS: Record<PerfCategory, { slow: number; verySlow: number }> = {
		appleScript: { slow: 150, verySlow: 500 },
		data: { slow: 16, verySlow: 50 },
		ui: { slow: 50, verySlow: 150 },
		other: { slow: 50, verySlow: 150 },
	};

	const severityStyle: Record<PerfStepRecord["severity"], string> = {
		ok: "color: #4CAF50",
		slow: "color: #FFC107",
		"very-slow": "color: #F44336; font-weight: bold",
	};

	const summaryStyleForSeverity = (severity: PerfStepRecord["severity"]): string => {
		return severityStyle[severity];
	};

	const getSeverity = (category: PerfCategory, ms: number): PerfStepRecord["severity"] => {
		const { slow, verySlow } = THRESHOLDS[category];
		if (ms > verySlow) return "very-slow";
		if (ms > slow) return "slow";
		return "ok";
	};

	const createNoopInteraction = (): PerfInteraction => {
		return {
			async step<T>(_name: string, _category: PerfCategory | undefined, fn: () => T | Promise<T>): Promise<T> {
				return await fn();
			},
			markStep() {
				// no-op
			},
			addMeta() {
				// no-op
			},
			end() {
				// no-op
			},
		};
	};

	const startInteraction = (options: PerfInteractionOptions): PerfInteraction => {
		if (!enabled) {
			return createNoopInteraction();
		}

		const { context, name, category = "other" } = options;
		const startedAt = performance.now();
		const steps: PerfStepRecord[] = [];
		const meta: Record<string, unknown> = { ...(options.meta ?? {}) };
		let ended = false;

		const recordStep = (stepName: string, stepCategory: PerfCategory, start: number, end: number) => {
			const durationMs = end - start;
			const severity = getSeverity(stepCategory, durationMs);
			steps.push({
				name: stepName,
				category: stepCategory,
				start,
				end,
				durationMs,
				severity,
			});
		};

		const interaction: PerfInteraction = {
			async step<T>(stepName: string, stepCategory: PerfCategory | undefined, fn: () => T | Promise<T>): Promise<T> {
				const cat = stepCategory ?? category;
				const s = performance.now();
				try {
					const result = await fn();
					const e = performance.now();
					recordStep(stepName, cat, s, e);
					return result;
				} catch (err) {
					const e = performance.now();
					recordStep(stepName, cat, s, e);
					throw err;
				}
			},

			markStep(stepName: string, stepCategory: PerfCategory, start: number, end: number) {
				recordStep(stepName, stepCategory, start, end);
			},

			addMeta(extra: Record<string, unknown>) {
				Object.assign(meta, extra);
			},

			end(status: PerfStatus = "ok") {
				if (ended) return;
				ended = true;

				try {
					const finishedAt = performance.now();
					const totalMs = finishedAt - startedAt;

					if (!steps.length) {
						const severity = getSeverity(category, totalMs);
						steps.push({
							name: "total",
							category,
							start: startedAt,
							end: finishedAt,
							durationMs: totalMs,
							severity,
						});
					}

					let worstSeverity: PerfStepRecord["severity"] = "ok";
					for (const step of steps) {
						if (step.severity === "very-slow") {
							worstSeverity = "very-slow";
							break;
						}
						if (step.severity === "slow" && worstSeverity === "ok") {
							worstSeverity = "slow";
						}
					}

					const label = `[AppleReminders][PERF][${context}] ${name} - ${totalMs.toFixed(1)}ms (${status})`;
					const style = summaryStyleForSeverity(worstSeverity);

					Logger.debug(
						context,
						`[PERF] ${name} completed in ${totalMs.toFixed(1)}ms (steps: ${steps.length}, status: ${status})`,
						{
							totalMs,
							status,
							meta,
							steps,
						},
					);

					console.groupCollapsed(`%c${label}`, style);
					const tableRows = steps.map((step) => ({
						step: step.name,
						category: step.category,
						durationMs: Number(step.durationMs.toFixed(1)),
						thresholdSlowMs: THRESHOLDS[step.category].slow,
						thresholdVerySlowMs: THRESHOLDS[step.category].verySlow,
						severity: step.severity,
					}));
					console.table(tableRows);

					for (const step of steps) {
						if (step.severity === "ok") continue;
						const stepStyle = severityStyle[step.severity];
						console.log(
							`%cSLOW step "${step.name}" (${step.category}) took ${step.durationMs.toFixed(1)}ms`,
							stepStyle,
						);
					}

					if (Object.keys(meta).length) {
						console.log("meta:", meta);
					}
				} catch {
					// Never let perf tracing break the plugin.
				} finally {
					try {
						console.groupEnd();
					} catch {
						// Ignore groupEnd errors.
					}
				}
			},
		};

		return interaction;
	};

	const measureAsync = async <T>(
		options: PerfInteractionOptions,
		fn: () => Promise<T>,
	): Promise<T> => {
		if (!enabled) {
			return await fn();
		}

		const interaction = startInteraction(options);
		let status: PerfStatus = "ok";
		try {
			const result = await interaction.step(options.name, options.category ?? "other", fn);
			return result;
		} catch (err) {
			status = "error";
			throw err;
		} finally {
			interaction.end(status);
		}
	};

	return {
		setEnabled(value: boolean) {
			enabled = value;
			Logger.debug("PerfTracer", `Performance tracing ${value ? "ENABLED" : "DISABLED"}`);
		},
		isEnabled(): boolean {
			return enabled;
		},
		startInteraction,
		measureAsync,
	};
})();

export { PerfTracer };

