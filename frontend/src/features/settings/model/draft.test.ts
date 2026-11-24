import { describe, expect, it } from 'vitest';
import { makeConfig } from '@/test/fixtures';
import { toConfigUpdate, toDraft } from '@/features/settings/model/draft';

describe('settings draft', () => {
	it('config -> draft -> update keeps the data', () => {
		const cfg = makeConfig();

		const upd = toConfigUpdate(toDraft(cfg));

		const result = {
			hasCvProfiles: 'cv_profiles' in upd, // CV profiles are saved by the /cv view – settings do not overwrite them
			keywords: upd.keywords,
			exclude_keywords: upd.exclude_keywords,
			max_pages: upd.max_pages,
			location: upd.location,
			headless: upd.headless,
			my_voivodeships: upd.my_voivodeships,
			alive_check: upd.alive_check,
		};
		const expected = {
			hasCvProfiles: false,
			keywords: cfg.keywords,
			exclude_keywords: cfg.exclude_keywords,
			max_pages: 2,
			location: 'Polska',
			headless: true,
			my_voivodeships: ['swietokrzyskie'],
			alive_check: { after_scrape: true, hours: 24 },
		};

		expect(result).toMatchObject(expected);
	});

	it('"show the browser window" is the inverse of headless', () => {
		const result = {
			visible: toDraft(makeConfig({ headless: false })).visible,
			headless: toConfigUpdate({ ...toDraft(makeConfig()), visible: true }).headless,
		};
		const expected = { visible: true, headless: false };

		expect(result).toEqual(expected);
	});

	it('cleans form text: empty lines, spaces, zeros', () => {
		const d = {
			...toDraft(makeConfig()),
			keywords: ' SQL \n\n Excel ',
			pages: 0,
			aliveHours: 0,
			location: '  Kraków ',
		};

		const upd = toConfigUpdate(d);

		const result = {
			keywords: upd.keywords,
			max_pages: upd.max_pages,
			location: upd.location,
			aliveHours: upd.alive_check?.hours,
		};
		const expected = { keywords: ['SQL', 'Excel'], max_pages: 2, location: 'Kraków', aliveHours: 24 };

		expect(result).toEqual(expected);
	});

	it('job boards: sends enabled, and list_urls/link_pattern only for those that have them', () => {
		const d = toDraft(makeConfig());
		d.sources.solidjobs.list_urls = [' https://a/{kw} ', '', 'https://b'];

		const result = toConfigUpdate(d).sources;
		const expected = {
			justjoin: { enabled: true },
			solidjobs: { enabled: false, list_urls: ['https://a/{kw}', 'https://b'], link_pattern: '/offer/' },
		};

		expect(result).toEqual(expected);
	});

	it('the draft is a copy – editing it does not change the original config', () => {
		const cfg = makeConfig();
		const d = toDraft(cfg);

		d.sources.justjoin.enabled = false;
		d.myVoi.push('lodzkie');

		const result = { enabled: cfg.sources.justjoin.enabled, myVoi: cfg.my_voivodeships };
		const expected = { enabled: true, myVoi: ['swietokrzyskie'] };

		expect(result).toEqual(expected);
	});
});
