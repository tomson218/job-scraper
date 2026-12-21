import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeMeta } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { RuleCard } from '@/features/rules/components/RuleCard';
import type { Rule } from '@/features/settings/types/config';

const rule: Rule = { id: 'r1', name: 'Mine', enabled: true, when: {}, action: { starred: 1 } };

function renderCard(onChange = vi.fn(), defaultOpen = true, shown: Rule = rule) {
	const r = renderWithProviders(
		<ul>
			<RuleCard
				rule={shown}
				position={1}
				meta={makeMeta()}
				isFirst
				isLast
				onChange={onChange}
				onRemove={vi.fn()}
				onMove={vi.fn()}
				defaultOpen={defaultOpen}
			/>
		</ul>,
	);
	return { ...r, onChange };
}

describe('RuleCard – English, working time and abroad conditions', () => {
	it('an English level chip adds the level to the rule', async () => {
		const { user, onChange } = renderCard();

		await user.click(within(screen.getByRole('group', { name: /English/ })).getByRole('button', { name: 'B1–B2' }));

		const result = onChange.mock.lastCall?.[0].when;
		const expected = { english: ['b'] };

		expect(result).toEqual(expected);
	});

	it('the working time chips come from the meta, plus "not stated"', async () => {
		const { user, onChange } = renderCard();
		const group = screen.getByRole('group', { name: /Working time/ });

		await user.click(within(group).getByRole('button', { name: 'not stated' }));

		const result = {
			options: within(group)
				.getAllByRole('button')
				.map(b => b.textContent),
			when: onChange.mock.lastCall?.[0].when,
		};
		const expected = {
			options: ['Full-time', 'Part-time', 'Temporary', 'not stated'],
			when: { employment: ['none'] },
		};

		expect(result).toEqual(expected);
	});

	it('"remote from abroad only" turns the condition on', async () => {
		const { user, onChange } = renderCard();

		await user.click(screen.getByRole('checkbox', { name: 'remote from abroad only' }));

		const result = onChange.mock.lastCall?.[0].when;
		const expected = { abroad_remote: true };

		expect(result).toEqual(expected);
	});
});

describe('RuleCard – folded conditions', () => {
	const remoteB2b: Rule = { ...rule, when: { remote: true, contract_only: ['b2b'] } };

	it('a folded rule shows the summary of its conditions and hides the fields', () => {
		renderCard(vi.fn(), false, remoteB2b);

		const result = {
			summary: screen.getByText(/^remote from Poland ·/).textContent,
			fields: screen.queryByRole('group', { name: /English/ }),
			expanded: screen.getByRole('button', { name: 'Conditions' }).getAttribute('aria-expanded'),
		};
		const expected = { summary: 'remote from Poland · Contract only: B2B', fields: null, expanded: 'false' };

		expect(result).toEqual(expected);
	});

	it('"Conditions" unfolds the fields', async () => {
		const { user } = renderCard(vi.fn(), false);

		await user.click(screen.getByRole('button', { name: 'Conditions' }));

		const result = screen.getByRole('group', { name: /English/ }).tagName;
		const expected = 'FIELDSET';

		expect(result).toBe(expected);
	});

	it('a rule without conditions says it takes every new offer', () => {
		renderCard(vi.fn(), false);

		const result = screen.getByText('every new offer').tagName;
		const expected = 'SPAN';

		expect(result).toBe(expected);
	});
});

describe('RuleCard – job categories', () => {
	it('ticking a subcategory in the dropdown adds it to the rule', async () => {
		const { user, onChange } = renderCard();

		await user.click(screen.getByRole('combobox', { name: 'Job categories of the rule' }));
		await user.click(await screen.findByRole('checkbox', { name: /Python/ }));

		const result = onChange.mock.lastCall?.[0].when;
		const expected = { categories: ['backend.python'] };

		expect(result).toEqual(expected);
	});

	it('unticking a whole category keeps nothing of it', async () => {
		const { user, onChange } = renderCard(vi.fn(), true, { ...rule, when: { categories: ['data'] } });

		await user.click(screen.getByRole('combobox', { name: 'Job categories of the rule' }));
		await user.click(await screen.findByRole('checkbox', { name: /Data & BI/ }));

		const result = onChange.mock.lastCall?.[0].when;
		const expected = { categories: [] };

		expect(result).toEqual(expected);
	});
});
