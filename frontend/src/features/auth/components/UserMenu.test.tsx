// The header shows who is logged in; an admin account gets an "admin" badge.
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeUser } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { db } from '@/test/mockDb';

describe('UserMenu – role badge', () => {
	it('an admin sees the "admin" badge next to the e-mail', async () => {
		renderRoute('/settings');

		const result = (await screen.findByText('admin')).closest('li')?.textContent;
		const expected = `${makeUser().email} admin`;

		expect(result).toBe(expected);
	});

	it('a plain user has no badge', async () => {
		db.user = makeUser({ role: 'user' });
		renderRoute('/settings');
		await screen.findAllByText(makeUser().email); // header and phone menu

		const result = screen.queryByText('admin');
		const expected = null;

		expect(result).toBe(expected);
	});
});
