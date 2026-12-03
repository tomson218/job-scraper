// Project convention: imports only through the "@/..." alias (not "./x" or "../x") – files are easier to move
// and it is obvious which feature something comes from.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*["']\.{1,2}\//;

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
		const path = join(dir, e.name);
		if (e.isDirectory()) return sourceFiles(path);
		return /\.(ts|tsx)$/.test(e.name) ? [path] : [];
	});
}

describe('import conventions', () => {
	it('src/ has no relative imports – only the @/ alias', () => {
		const result = sourceFiles(SRC).flatMap(file =>
			readFileSync(file, 'utf-8')
				.split('\n')
				.flatMap((line, i) =>
					RELATIVE_IMPORT.test(line) ? [`${relative(SRC, file)}:${i + 1}  ${line.trim()}`] : [],
				),
		);
		const expected: string[] = [];

		expect(result, 'replace with an import from "@/..."').toEqual(expected);
	});

	it('there are no barrel files (index.ts) – imports go straight to the source file', () => {
		const result = sourceFiles(SRC)
			.filter(file => /[\\/]index\.tsx?$/.test(file))
			.map(file => relative(SRC, file));
		const expected: string[] = [];

		expect(result, 'delete index.ts and import directly from the file').toEqual(expected);
	});
});
