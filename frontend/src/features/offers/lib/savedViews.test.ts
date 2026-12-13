import { describe, expect, it } from 'vitest';
import { withView, withoutView } from '@/features/offers/lib/savedViews';

const views = [{ name: 'SQL', path: '/offers/active?q=sql' }];

describe('saved views', () => {
	it('replaces a view with the same name', () => {
		const result = withView(views, { name: 'sql', path: '/offers/all' });
		const expected = [{ name: 'sql', path: '/offers/all' }];

		expect(result).toEqual(expected);
	});

	it('removes a view by name', () => {
		const result = withoutView(views, 'SQL');
		const expected: typeof views = [];

		expect(result).toEqual(expected);
	});
});
