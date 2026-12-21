import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { OfferStateBadges } from '@/features/offers/components/OfferStateBadges';
import type { Offer } from '@/features/offers/types/offer';

const names = { justjoin: 'justjoin.it', pracuj: 'pracuj.pl' };

function renderBadges(offer: Offer, isNew = false) {
	return renderWithProviders(
		<ul>
			<OfferStateBadges offer={offer} isNew={isNew} sourceNames={names} cvNames={{ cv1: 'Data' }} />
		</ul>,
	);
}

describe('OfferStateBadges', () => {
	it('a plain offer shows only its status and job board', () => {
		renderBadges(makeOffer());

		const result = screen.getAllByRole('listitem').length;
		const expected = 2;

		expect(result).toBe(expected);
	});

	it('marks an expired and new offer, with the reason in the tooltip', () => {
		renderBadges(makeOffer({ alive: 'dead', alive_note: 'Offer closed' }), true);

		const result = {
			expiredTitle: screen.getByText('EXPIRED').getAttribute('title'),
			isNew: screen.queryByText('NEW') !== null,
		};
		const expected = { expiredTitle: 'Offer closed', isNew: true };

		expect(result).toEqual(expected);
	});

	it('an expired offer gets one EXPIRED label with its end date, not a second status badge', () => {
		renderBadges(
			makeOffer({
				status: 'expired',
				alive: 'dead',
				alive_note: 'HTTP 404',
				expired_at: '2026-12-01T10:00:00+00:00',
			}),
		);

		const result = {
			labels: screen.getAllByText(/expired/i).length,
			title: screen.getByText('EXPIRED').getAttribute('title'),
		};
		const expected = { labels: 1, title: expect.stringMatching(/^HTTP 404\nEnded: /) };

		expect(result).toEqual(expected);
	});

	it('shows the name of the CV sent, falling back to its id when the profile is gone', () => {
		renderBadges(makeOffer({ applied_cv: 'cv1' }));
		renderBadges(makeOffer({ applied_cv: 'deleted-cv' }));

		const result = screen.getAllByText(/CV sent:/).map(el => el.textContent?.trim());
		const expected = ['CV sent: Data', 'CV sent: deleted-cv'];

		expect(result).toEqual(expected);
	});

	it('links the copies on other job boards, using the raw key for an unknown board', () => {
		const also_on = [
			{ source: 'pracuj', url: 'https://pracuj.example/1' },
			{ source: 'olx', url: 'https://olx.example/1' },
		];
		renderBadges(makeOffer({ also_on }));

		const result = screen.getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')]);
		const expected = [
			['+ pracuj.pl', 'https://pracuj.example/1'],
			['+ olx', 'https://olx.example/1'],
		];

		expect(result).toEqual(expected);
	});

	it('shows how many collapsed copies the offer has', () => {
		renderBadges(makeOffer({ variants: 3 }));

		const result = screen.queryByText('+3 variants') !== null;
		const expected = true;

		expect(result).toBe(expected);
	});

	it('shows the job board key when it has no display name', () => {
		renderBadges(makeOffer({ source: 'remotive' }));

		const result = screen.queryByText('remotive') !== null;
		const expected = true;

		expect(result).toBe(expected);
	});
});
