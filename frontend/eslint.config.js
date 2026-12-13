// ESLint (flat config). TypeScript 7 lacks the API typescript-eslint relies on,
// so Babel parses TS/TSX (syntax only – type checking is done by `npm run typecheck`).
import js from '@eslint/js';
import babelParser from '@babel/eslint-parser';
import barrelFiles from 'eslint-plugin-barrel-files';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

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
	// recommended JavaScript rules (ESLint's own default set)
	{ files: ['**/*.{js,ts,tsx}'], ...js.configs.recommended },
	{ files: ['**/*.{js,ts,tsx}'], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
	// recommended React Hooks rules (rules of hooks, effect dependencies, React Compiler checks)
	{ files: ['src/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
	{
		files: ['src/**/*.{ts,tsx}'],
		rules: {
			// TypeScript checks these itself (`npm run typecheck`); the core rules misread type-only code
			'no-undef': 'off',
			'no-unused-vars': 'off',
			'no-redeclare': 'off',
			// project convention: no nested expressions – extract a named variable or helper function
			'no-nested-ternary': 'error',
		},
	},
	{
		// project convention: form controls are shadcn/ui components (Button, Input, Label, Select, Textarea…),
		// raw tags only inside the components/ui wrappers themselves
		files: ['src/**/*.tsx'],
		ignores: ['src/shared/components/ui/**'],
		rules: {
			'no-restricted-syntax': [
				'error',
				{
					selector: 'JSXOpeningElement[name.name=/^(button|input|label|select|option|textarea)$/]',
					message:
						'Use the shadcn/ui component (Button, Input, Label, OptionSelect / Select, Textarea) instead of a raw form tag.',
				},
			],
		},
	},
	{
		files: ['src/**/*.{ts,tsx}'],
		plugins: { 'barrel-files': barrelFiles },
		rules: {
			// project convention (CLAUDE.md): no barrel files – import straight from the source file
			'barrel-files/avoid-barrel-files': ['warn', { amountOfExportsToConsiderModuleAsBarrel: 2 }],
			'barrel-files/avoid-re-export-all': 'warn',
		},
	},
];
