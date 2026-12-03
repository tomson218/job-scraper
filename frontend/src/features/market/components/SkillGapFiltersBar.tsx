import { CheckField } from '@/shared/components/CheckField';
import { Field } from '@/shared/components/FormParts';
import type { LabeledKey } from '@/features/meta/types/meta';
import type { SkillGapFilters } from '@/features/market/types/skillGaps';

interface Props {
	filters: SkillGapFilters;
	onChange: (patch: Partial<SkillGapFilters>) => void;
	onlyMissing: boolean;
	onOnlyMissingChange: (v: boolean) => void;
	/** [id, name] of the CV profiles */
	profiles: LabeledKey[];
	keywords: string[];
}

const PERIODS: [number, string][] = [
	[7, 'ostatnie 7 dni'],
	[30, 'ostatnie 30 dni'],
	[90, 'ostatnie 90 dni'],
	[0, 'wszystkie'],
];

const selectClass = 'h-9 rounded-md border bg-background px-2 text-sm';

/** Report filters: CV profile, period, phrase, "only missing from the CV". */
export function SkillGapFiltersBar({
	filters: f,
	onChange,
	onlyMissing,
	onOnlyMissingChange,
	profiles,
	keywords,
}: Props) {
	return (
		<p className='flex flex-wrap items-end gap-4'>
			<Field label='Porównaj z CV'>
				<select className={selectClass} value={f.cv} onChange={e => onChange({ cv: e.target.value })}>
					<option value=''>wszystkie profile</option>
					{profiles.map(([id, name]) => (
						<option key={id} value={id}>
							{name}
						</option>
					))}
				</select>
			</Field>
			<Field label='Oferty z okresu'>
				<select
					className={selectClass}
					value={f.days}
					onChange={e => onChange({ days: Number(e.target.value) })}>
					{PERIODS.map(([days, label]) => (
						<option key={days} value={days}>
							{label}
						</option>
					))}
				</select>
			</Field>
			<Field label='Fraza'>
				<select className={selectClass} value={f.keyword} onChange={e => onChange({ keyword: e.target.value })}>
					<option value=''>wszystkie frazy</option>
					{keywords.map(k => (
						<option key={k} value={k}>
							{k}
						</option>
					))}
				</select>
			</Field>
			<CheckField
				className='h-9'
				label='Tylko brakujące w CV'
				checked={onlyMissing}
				onChange={onOnlyMissingChange}
			/>
		</p>
	);
}
