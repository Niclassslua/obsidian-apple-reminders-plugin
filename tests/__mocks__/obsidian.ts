// Re-export real moment so reminder-markdown.ts works in test context.
// moment uses `export = moment` syntax; esbuild exposes it as .default at runtime.
// @ts-ignore – TypeScript sees no 'default' export, but esbuild's CJS interop provides one.
export { default as moment } from 'moment';

// Stub classes (used as types or silent no-ops by the modules under test)
export class TFile { path = ''; name = ''; basename = ''; extension = ''; stat = { mtime: 0, ctime: 0, size: 0 }; }
export class Editor {}
export class App {}
export class Plugin {}
export class Vault {}
export class Notice { constructor(_msg: string) {} }
