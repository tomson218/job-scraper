import { describe, expect, it } from 'vitest';
import { toConfigUpdate, toDraft } from '@/features/settings/model/draft';
import { makeConfig } from '@/test/settingsFixtures';

describe('settings draft – rules and blacklists', () => {
	it('config -> draft -> update keeps rules, blacklists, auto and follow-up', () => {
		const cfg = makeConfig({ followup_days: 10, rules_auto: false });

		const upd = toConfigUpdate(toDraft(cfg));

		const result = {
			rules: upd.rules,
			rules_auto: upd.rules_auto,
			followup_days: upd.followup_days,
			blacklist: upd.blacklist,
		};
		const expected = {
			rules: cfg.rules,
			rules_auto: false,
			followup_days: 10,
			blacklist: { titles: ['magazynier'], companies: [], phrases: [] },
		};

		expect(result).toMatchObject(expected);
	});

	it('blacklists from a textarea: one entry per line, no empty ones', () => {
		const d = {
			...toDraft(makeConfig()),
			blTitles: ' magazynier \n\npraca na produkcji',
			blPhrases: 'prawo jazdy kat. C',
		};

		const result = toConfigUpdate(d).blacklist;
		const expected = {
			titles: ['magazynier', 'praca na produkcji'],
			companies: [],
			phrases: ['prawo jazdy kat. C'],
		};

		expect(result).toEqual(expected);
	});

	it('the draft is a copy – editing rules does not change the config', () => {
		const cfg = makeConfig();
		const d = toDraft(cfg);

		d.rules[0].name = 'zmienione';

		const result = cfg.rules[0].name;
		const expected = 'Tylko B2B';

		expect(result).toBe(expected);
	});
});
