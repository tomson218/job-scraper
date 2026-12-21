// Project convention: no source file (tests included) is longer than MAX_LINES – a longer one is split by
// responsibility (see ai-docs/frontend-conventions.md).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const MAX_LINES = 250;

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
		const path = join(dir, e.name);
		if (e.isDirectory()) return sourceFiles(path);
		return /\.(ts|tsx)$/.test(e.name) ? [path] : [];
	});
}

const lineCount = (file: string) =>
	readFileSync(file, 'utf-8')
		.replace(/\r?\n$/, '')
		.split(/\r?\n/).length;

describe('file length', () => {
	it(`no file in src/ is longer than ${MAX_LINES} lines`, () => {
		const result = sourceFiles(SRC)
			.filter(file => lineCount(file) > MAX_LINES)
			.map(file => `${relative(SRC, file)} – ${lineCount(file)} lines`);
		const expected: string[] = [];

		expect(result, 'split the file by responsibility').toEqual(expected);
	});
});
