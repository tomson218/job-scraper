import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, fitsTab, toParams } from '@/features/offers/filters/model';
import { filtersFromSearch, offersPath, searchFromFilters } from '@/features/offers/filters/url';
import type { Filters } from '@/features/offers/types/filters';
import { makeOffer } from '@/test/fixtures';

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

describe('new filters: hybrid, abroad, experience, group, follow-up', () => {
	it('toParams sends only the values that are set', () => {
		const set = toParams(f({ hybrid: true, noAbroad: true, exp: 'unknown', group: 'Magazyn' }));
		const empty = toParams(f());
		const optionalKeys = ['hybrid', 'no_abroad', 'exp', 'group', 'followup'];

		const result = { set: Object.fromEntries(set), keysInEmpty: optionalKeys.filter(k => empty.has(k)) };
		const expected = {
			set: expect.objectContaining({ hybrid: '1', no_abroad: '1', exp: 'unknown', group: 'Magazyn' }),
			keysInEmpty: [],
		};

		expect(result).toEqual(expected);
	});

	it('sends follow-up only in the "Aplikowałem" tab', () => {
		const result = {
			applied: toParams(f({ followup: true, status: 'applied' })).get('followup'),
			activeHasFollowup: toParams(f({ followup: true, status: 'active' })).has('followup'),
		};
		const expected = { applied: '1', activeHasFollowup: false };

		expect(result).toEqual(expected);
	});

	it('"+ zdalne z Polski" is off by default – a voivodeship shows only its own offers', () => {
		const result = {
			defaultVoiRemote: DEFAULT_FILTERS.voiRemote,
			sendsVoiRemote: toParams(f({ voi: ['swietokrzyskie'] })).has('voi_remote'),
			search: searchFromFilters(f({ voi: ['swietokrzyskie'], voiRemote: true })).toString(),
		};
		const expected = {
			defaultVoiRemote: false,
			sendsVoiRemote: false,
			search: 'voi=swietokrzyskie&voi_remote=1',
		};

		expect(result).toEqual(expected);
	});

	it('URL <-> filters: new fields survive a reload, invalid values -> defaults', () => {
		const filters = f({
			status: 'remote',
			hybrid: true,
			noAbroad: true,
			exp: '2',
			group: 'Data / BI',
			voiRemote: true,
			voi: ['slaskie'],
		});

		const result = {
			roundTrip: filtersFromSearch('remote', searchFromFilters(filters)),
			interviewPath: offersPath(f({ status: 'interview' })),
			invalidExp: filtersFromSearch('active', new URLSearchParams('exp=7')).exp,
		};
		const expected = { roundTrip: filters, interviewPath: '/offers/interview', invalidExp: '' };

		expect(result).toEqual(expected);
	});

	it('fitsTab: the "Zdalne" tab – remote from Poland, without abroad and rejected offers', () => {
		const remote = f({ status: 'remote' });

		const result = [
			fitsTab(makeOffer({ remote: 1 }), remote),
			fitsTab(makeOffer({ remote: 1, abroad: 1 }), remote),
			fitsTab(makeOffer({ remote: 1, status: 'rejected' }), remote),
			fitsTab(makeOffer({ remote: 0 }), remote),
		];
		const expected = [true, false, false, false];

		expect(result).toEqual(expected);
	});
});
