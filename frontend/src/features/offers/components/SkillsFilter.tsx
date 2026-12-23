import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { OptionSelect } from '@/shared/components/OptionSelect';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { FilterChip } from '@/features/offers/components/FilterChip';
import { FilterRow } from '@/features/offers/components/FilterRow';
import { addSkill, atLeastValues, skillChoices } from '@/features/offers/filters/skills';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { toggle } from '@/shared/common/toggle';
import { t } from '@/shared/translations/translate';

/** "Skills": offers asking for at least N of the chosen skills, e.g. 3 of 8 (chips = the skills of your CVs). */
export function SkillsFilter({ filters: f, update }: { filters: Filters; update: FiltersUpdate }) {
	const { data: meta } = useMeta();
	const [typed, setTyped] = useState('');
	const chips = skillChoices(meta?.skill_options ?? [], f.skills);
	const total = f.skills.length;
	const hasSkills = total > 0;
	const atLeastOptions = atLeastValues(total).map(min => ({
		value: String(min),
		label: t('at least {min} of {total}', { min, total }),
	}));
	const canAdd = typed.trim() !== '';

	const addTyped = () => {
		update({ skills: addSkill(f.skills, typed) });
		setTyped('');
	};

	return (
		<FilterRow legend={t('Skills')}>
			{chips.map(name => (
				<FilterChip
					key={name}
					on={f.skills.includes(name)}
					onClick={() => update({ skills: toggle(f.skills, name) })}>
					{name}
				</FilterChip>
			))}
			<form
				className='flex shrink-0 items-center gap-1'
				onSubmit={e => {
					e.preventDefault();
					if (canAdd) addTyped();
				}}>
				<Input
					className='h-7 w-32 bg-card'
					value={typed}
					placeholder={t('other skill…')}
					aria-label={t('Add a skill to the filter')}
					onChange={e => setTyped(e.target.value)}
				/>
				<Button type='submit' variant='ghost' size='icon-sm' disabled={!canAdd} aria-label={t('Add skill')}>
					<Plus />
				</Button>
			</form>
			{hasSkills && (
				<OptionSelect
					label={t('How many of the chosen skills an offer needs')}
					value={String(f.minSkills)}
					options={atLeastOptions}
					onChange={v => update({ minSkills: Number(v) })}
					className='h-7 w-auto'
				/>
			)}
			{hasSkills && (
				<Button variant='ghost' size='sm' className='h-7' onClick={() => update({ skills: [] })}>
					<X /> {t('clear skills')}
				</Button>
			)}
		</FilterRow>
	);
}
