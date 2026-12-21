import { OptionSelect } from '@/shared/components/OptionSelect';
import { CategoryPicker } from '@/shared/components/CategoryPicker';
import { RemovableChips } from '@/shared/components/RemovableChips';
import { Field } from '@/shared/components/FormParts';
import { categoryLabel, OTHER } from '@/shared/common/categories';
import type { CategoryNode } from '@/shared/common/categories';
import type { Draft } from '@/features/settings/types/draft';
import { roleTitles, unchosen } from '@/features/settings/model/searchPicks';
import { t } from '@/shared/translations/translate';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
	/** the categories with their subcategories and job titles (GET /api/meta) */
	tree: CategoryNode[];
	/** every skill of the dictionary (GET /api/meta → skill_names) */
	skillNames: string[];
}

/** Roles (categories / subcategories) and skills to search for – each role in English and Polish. */
export function SearchPicks({ draft: d, onChange: set, tree, skillNames }: Props) {
	const pickable = tree.filter(c => c.key !== OTHER);
	const titles = roleTitles(pickable, d.searchRoles);
	return (
		<>
			<Field
				label={t('Roles to search for')}
				hint={
					titles.length
						? t('Searched in English and Polish: {titles}', { titles: titles.join(', ') })
						: t('Pick a category or a role – it is searched by its English and Polish job titles')
				}>
				<span className='flex flex-wrap items-center gap-2'>
					<CategoryPicker
						tree={pickable}
						chosen={d.searchRoles}
						onChange={searchRoles => set({ searchRoles })}
						name={t('Roles to search for')}
					/>
					<RemovableChips
						items={d.searchRoles.map(key => ({ key, label: categoryLabel(pickable, key) }))}
						label={t('Chosen roles')}
						onRemove={key => set({ searchRoles: d.searchRoles.filter(k => k !== key) })}
					/>
				</span>
			</Field>
			<SkillPicks
				chosen={d.searchSkills}
				skillNames={skillNames}
				onChange={searchSkills => set({ searchSkills })}
			/>
		</>
	);
}

/** A skill chosen from the dictionary (only dictionary skills are searched); the chosen ones as removable chips. */
function SkillPicks({
	chosen,
	skillNames,
	onChange,
}: {
	chosen: string[];
	skillNames: string[];
	onChange: (skills: string[]) => void;
}) {
	const options = [
		{ value: '', label: t('Add a skill to search for') },
		...unchosen(skillNames, chosen).map(name => ({ value: name, label: name })),
	];
	return (
		<Field label={t('Skills to search for')} hint={t('e.g. React matches React.js and ReactJS too')}>
			<span className='flex flex-wrap items-center gap-2'>
				<OptionSelect
					label={t('Add a skill to search for')}
					value=''
					options={options}
					onChange={name => name && onChange([...chosen, name])}
					className='h-8 w-56'
				/>
				<RemovableChips
					items={chosen.map(name => ({ key: name, label: name }))}
					label={t('Chosen skills')}
					onRemove={name => onChange(chosen.filter(s => s !== name))}
				/>
			</span>
		</Field>
	);
}
