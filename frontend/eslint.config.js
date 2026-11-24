// ESLint (flat config). TypeScript 7 lacks the API typescript-eslint relies on,
// so Babel parses TS/TSX (syntax only – type checking is done by `npm run typecheck`).
import babelParser from '@babel/eslint-parser';
import barrelFiles from 'eslint-plugin-barrel-files';

/** Babel parser for parsing only (nothing is transpiled) – with the given syntax plugins. */
const babel = plugins => ({
	parser: babelParser,
	parserOptions: {
		requireConfigFile: false,
		babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins } },
	},
});

export default [
	{ ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
	// .ts without JSX – otherwise generics like `<T,>(x: T) => …` are read as tags
	{ files: ['src/**/*.ts'], languageOptions: babel(['typescript']) },
	{ files: ['src/**/*.tsx'], languageOptions: babel(['typescript', 'jsx']) },
	{
		files: ['src/**/*.{ts,tsx}'],
		plugins: { 'barrel-files': barrelFiles },
		rules: {
			// project convention (.claude/agents/claudiola.md): no barrel files – import straight from the source file
			'barrel-files/avoid-barrel-files': ['warn', { amountOfExportsToConsiderModuleAsBarrel: 2 }],
			'barrel-files/avoid-re-export-all': 'warn',
		},
	},
];
