import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RepostBadge } from '@/features/offers/components/RepostBadge';

describe('RepostBadge', () => {
	it('says what happened before and links to the earlier ad', () => {
		const repost = { kind: 'rejected', source: 'olx', url: 'https://example.com/old', first_seen: '2026-11-01' };

		render(<RepostBadge repost={{ ...repost, kind: 'rejected' }} sourceName='OLX praca' />);

		const link = screen.getByRole('link');
		const result = [link.textContent?.trim(), link.getAttribute('href')];
		const expected = ['You rejected this before', 'https://example.com/old'];
		expect(result).toEqual(expected);
	});
});
