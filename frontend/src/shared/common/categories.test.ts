import { describe, expect, it } from 'vitest';
import {
	categoryLabel,
	categoryLabels,
	categoryNames,
	categoryState,
	isSubChosen,
	searchCategories,
	toggleCategory,
	toggleSub,
} from '@/shared/common/categories';
import type { CategoryNode } from '@/shared/common/categories';

const backend: CategoryNode = {
	key: 'backend',
	name: 'Backend',
	subcategories: [
		{ key: 'backend.java', name: 'Java' },
		{ key: 'backend.python', name: 'Python' },
		{ key: 'backend.go', name: 'Go' },
	],
};
const data: CategoryNode = {
	key: 'data',
	name: 'Data & BI',
	subcategories: [{ key: 'data.bi', name: 'BI Developer' }],
};
const other: CategoryNode = { key: 'other', name: 'Other', subcategories: [] };
const tree = [backend, data, other];
const [java, python, go] = backend.subcategories;

describe('category state', () => {
	it.each([
		[['backend'], 'all'],
		[['backend.python'], 'some'],
		[['data'], 'none'],
		[[], 'none'],
	] as const)('%j -> %s', (chosen, expected) => {
		const result = categoryState([...chosen], backend);
		expect(result).toBe(expected);
	});

	it('a subcategory counts as chosen through its whole category', () => {
		const result = [isSubChosen(['backend'], java), isSubChosen(['backend.go'], java)];
		const expected = [true, false];
		expect(result).toEqual(expected);
	});
});

describe('toggleCategory', () => {
	it('choosing a category replaces its separate subcategories', () => {
		const result = toggleCategory(['data', 'backend.java'], backend);
		const expected = ['data', 'backend'];
		expect(result).toEqual(expected);
	});

	it('unticking a fully chosen category drops it', () => {
		const result = toggleCategory(['backend', 'data'], backend);
		const expected = ['data'];
		expect(result).toEqual(expected);
	});
});

describe('toggleSub', () => {
	it('ticks and unticks a single subcategory', () => {
		const ticked = toggleSub([], backend, python);
		const result = { ticked, unticked: toggleSub(ticked, backend, python) };
		const expected = { ticked: ['backend.python'], unticked: [] };
		expect(result).toEqual(expected);
	});

	it('unticking one subcategory of a chosen category keeps the others', () => {
		const result = toggleSub(['backend', 'data'], backend, python);
		const expected = ['data', 'backend.java', 'backend.go'];
		expect(result).toEqual(expected);
	});

	it('ticking the last missing subcategory chooses the whole category', () => {
		const result = toggleSub(['backend.java', 'backend.go'], backend, python);
		const expected = ['backend'];
		expect(result).toEqual(expected);
	});

	it('ticking the only subcategory chooses its category', () => {
		const result = toggleSub([], data, data.subcategories[0]);
		const expected = ['data'];
		expect(result).toEqual(expected);
	});

	it('leaves the other categories alone', () => {
		const result = toggleSub(['other'], backend, go);
		const expected = ['other', 'backend.go'];
		expect(result).toEqual(expected);
	});
});

describe('categoryLabel', () => {
	it.each([
		['backend.python', 'Backend › Python'],
		['backend', 'Backend'],
		['backend.cobol', 'Backend'],
		['unknown', 'unknown'],
	])('%s -> %s', (key, expected) => {
		const result = categoryLabel(tree, key);
		expect(result).toBe(expected);
	});
});

describe('categoryLabels and categoryNames', () => {
	it('names the chosen keys in their order', () => {
		const result = categoryLabels(tree, ['data', 'backend.go']);
		const expected = 'Data & BI, Backend › Go';
		expect(result).toBe(expected);
	});

	it('maps every category and subcategory key to its label', () => {
		const result = categoryNames(tree);
		const expected = {
			backend: 'Backend',
			'backend.java': 'Backend › Java',
			'backend.python': 'Backend › Python',
			'backend.go': 'Backend › Go',
			data: 'Data & BI',
			'data.bi': 'Data & BI › BI Developer',
			other: 'Other',
		};
		expect(result).toEqual(expected);
	});
});

describe('searchCategories', () => {
	it('an empty search keeps everything', () => {
		const result = searchCategories(tree, '  ');
		expect(result).toBe(tree);
	});

	it('a category name keeps all its subcategories', () => {
		const result = searchCategories(tree, 'back');
		const expected = [backend];
		expect(result).toEqual(expected);
	});

	it('a subcategory name keeps only the matching subcategories', () => {
		const result = searchCategories(tree, 'PYTH');
		const expected = [{ ...backend, subcategories: [python] }];
		expect(result).toEqual(expected);
	});
});
