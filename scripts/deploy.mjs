import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'deploy', 'obsidian-apple-reminders-plugin');

async function ensureCleanDir(dir) {
	await fs.rm(dir, { recursive: true, force: true });
	await fs.mkdir(dir, { recursive: true });
}

async function copyFile(relPath) {
	await fs.copyFile(path.join(ROOT, relPath), path.join(OUT_DIR, relPath));
}

async function copyDir(relPath) {
	const src = path.join(ROOT, relPath);
	const dst = path.join(OUT_DIR, relPath);
	await fs.mkdir(path.dirname(dst), { recursive: true });
	await fs.cp(src, dst, { recursive: true });
}

await ensureCleanDir(OUT_DIR);

// Core plugin runtime artifacts
await copyFile('main.js');
await copyFile('manifest.json');
await copyFile('styles.css');

// Optional assets used by the view
try { await copyDir('icons'); } catch { /* optional */ }

// Optional native helper (and any other bin artifacts)
try { await copyDir('bin'); } catch { /* optional */ }

console.log(`Deployment copy ready: ${OUT_DIR}`);

