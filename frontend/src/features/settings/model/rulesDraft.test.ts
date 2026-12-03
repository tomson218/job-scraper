import { describe, expect, it } from 'vitest';
import { groupsToText, textToGroups, toConfigUpdate, toDraft } from '@/features/settings/model/draft';
import { makeConfig } from '@/test/fixtures';

describe('settings draft – rules, blacklists, position groups', () => {
	it('groups: text "Name: a | b" <-> list', () => {
		const groups = [
			{ name: 'Magazyn', patterns: ['magazyn', 'warehouse'] },
			{ name: 'Python', patterns: ['python'] },
		];

		const text = groupsToText(groups);

		const result = { text, parsedBack: textToGroups(text) };
		const expected = { text: 'Magazyn: magazyn | warehouse\nPython: python', parsedBack: groups };

		expect(result).toEqual(expected);
	});

	it('a group without a colon or without patterns: the name is the pattern, empty lines are skipped', () => {
		const result = textToGroups('Tester\n\n  QA :  \n');
		const expected = [
			{ name: 'Tester', patterns: ['Tester'] },
			{ name: 'QA', patterns: ['QA'] },
		];

		expect(result).toEqual(expected);
	});

	it('config -> draft -> update keeps rules, blacklists, auto and follow-up', () => {
		const cfg = makeConfig({ followup_days: 10, rules_auto: false });

		const upd = toConfigUpdate(toDraft(cfg));

		const result = {
			rules: upd.rules,
			rules_auto: upd.rules_auto,
			followup_days: upd.followup_days,
			blacklist: upd.blacklist,
			title_groups: upd.title_groups,
		};
		const expected = {
			rules: cfg.rules,
			rules_auto: false,
			followup_days: 10,
			blacklist: { titles: ['magazynier'], companies: [], phrases: [] },
			title_groups: cfg.title_groups,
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
