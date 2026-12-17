import { describe, expect, it } from 'vitest';
import { makeConfig } from '@/test/fixtures';
import { groupsToText, textToGroups, toConfigUpdate, toDraft } from '@/features/settings/model/draft';
import type { Config } from '@/features/settings/types/config';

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

	it('fills defaults for a config saved before the optional fields existed', () => {
		const {
			exclude_keywords: _e,
			rules: _r,
			blacklist: _b,
			title_groups: _t,
			alive_check: _a,
			travel: _tr,
			my_voivodeships: _m,
			followup_days: _f,
			...old
		} = makeConfig({ rules_auto: false });
		const cfg = { ...old, home: {}, location: undefined } as unknown as Config;

		const d = toDraft(cfg);

		const result = {
			exclude: d.exclude,
			location: d.location,
			myVoi: d.myVoi,
			aliveAfter: d.aliveAfter,
			aliveHours: d.aliveHours,
			rules: d.rules,
			rulesAuto: d.rulesAuto,
			blTitles: d.blTitles,
			groups: d.groups,
			followupDays: d.followupDays,
			homeName: d.homeName,
			homeLat: d.homeLat,
			travelAfter: d.travelAfter,
		};
		const expected = {
			exclude: '',
			location: '',
			myVoi: [],
			aliveAfter: true,
			aliveHours: 24,
			rules: [],
			rulesAuto: false,
			blTitles: '',
			groups: '',
			followupDays: 14,
			homeName: 'Jędrzejów',
			homeLat: '',
			travelAfter: true,
		};

		expect(result).toEqual(expected);
	});

	it('never puts the stored e-mail password into the form', () => {
		const cfg = makeConfig();
		cfg.notify = { ...cfg.notify, password: 'secret', password_set: true };

		const result = toDraft(cfg).notify.password;
		const expected = '';

		expect(result).toBe(expected);
	});

	it('home: a blank name falls back to the default, coordinates accept a decimal comma', () => {
		const d = { ...toDraft(makeConfig()), homeName: '  ', homeLat: '50,65', homeLon: ' ' };

		const result = toConfigUpdate(d).home;
		const expected = { name: 'Jędrzejów', lat: 50.65, lon: null };

		expect(result).toEqual(expected);
	});

	it('notify: numbers from the form become numbers and password_set is not sent', () => {
		const d = toDraft(makeConfig());
		d.notify = { ...d.notify, smtp_port: '465' as unknown as number, min_fit: 'abc' as unknown as number };

		const upd = toConfigUpdate(d).notify;

		const result = {
			port: upd?.smtp_port,
			minFit: upd?.min_fit,
			hasPasswordSet: upd ? 'password_set' in upd : true,
		};
		const expected = { port: 465, minFit: 0, hasPasswordSet: false };

		expect(result).toEqual(expected);
	});

	it('an empty follow-up period falls back to 14 days, a job board without link_pattern sends an empty one', () => {
		const d = { ...toDraft(makeConfig()), followupDays: 0 };
		d.sources.solidjobs.link_pattern = undefined;

		const upd = toConfigUpdate(d);

		const result = { followup: upd.followup_days, pattern: upd.sources?.solidjobs.link_pattern };
		const expected = { followup: 14, pattern: '' };

		expect(result).toEqual(expected);
	});
});

describe('title groups text', () => {
	it('groups -> text -> groups keeps the data', () => {
		const groups = [
			{ name: 'Magazyn', patterns: ['magazyn', 'warehouse'] },
			{ name: 'IT', patterns: ['developer'] },
		];

		const result = textToGroups(groupsToText(groups));
		const expected = groups;

		expect(result).toEqual(expected);
	});

	it('a line without a colon or patterns uses the name as the only pattern; blank names are dropped', () => {
		const result = textToGroups('Kierowca\nLogistyka:  | \n: orphan\n\n');
		const expected = [
			{ name: 'Kierowca', patterns: ['Kierowca'] },
			{ name: 'Logistyka', patterns: ['Logistyka'] },
		];

		expect(result).toEqual(expected);
	});
});
