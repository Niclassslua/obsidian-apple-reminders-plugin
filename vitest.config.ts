import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globals: false,
		environment: 'node',
		include: ['tests/**/*.test.ts'],
		coverage: {
			provider: 'v8',
			include: [
				'src/data/applescript-parser.ts',
				'src/data/errors.ts',
				'src/data/link-registry.ts',
				'src/data/reminder-link-state.ts',
				'src/features/reminder-markdown.ts',
				'src/features/linked-checkbox-sync.ts',
				'src/features/drag-drop-payload.ts',
			],
			reporter: ['text', 'html'],
		},
	},
	resolve: {
		alias: {
			obsidian: __dirname + '/tests/__mocks__/obsidian.ts',
		},
	},
});
