import { useState } from 'react';
import { PageHeader, PageState } from '@/shared/components/Page';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { LabeledKey } from '@/features/meta/types/meta';
import { useSkillGaps } from '@/features/market/api/queries/useSkillGaps';
import { SkillGapFiltersBar } from '@/features/market/components/SkillGapFiltersBar';
import { SkillGapTable } from '@/features/market/components/SkillGapTable';
import type { SkillDemand, SkillGapFilters } from '@/features/market/types/skillGaps';

const DEFAULT_FILTERS: SkillGapFilters = { days: 30, keyword: '', cv: '' };

const isMissing = (s: SkillDemand) => !s.in_cv;
const hasSkills = (skills: SkillDemand[]) => skills.length > 0;

/** The /market view – which skills your offers ask for most often and which of them your CV lacks. */
export function MarketPage() {
	const { data: meta } = useMeta();
	const [filters, setFilters] = useState<SkillGapFilters>(DEFAULT_FILTERS);
	const [onlyMissing, setOnlyMissing] = useState(false);
	const report = useSkillGaps(filters);

	const profiles: LabeledKey[] = (meta?.cv_profiles ?? []).map(p => [p.id, p.name]);
	const keywords = meta?.keywords ?? [];
	const allSkills = report.data?.skills ?? [];
	const missingSkills = allSkills.filter(isMissing);
	const skills = onlyMissing ? missingSkills : allSkills;
	const summary = `Policzono ${report.data?.offers ?? 0} aktywnych ofert · brak w CV: ${missingSkills.length} z ${allSkills.length} najczęstszych umiejętności`;
	const showTable = hasSkills(skills);

	return (
		<main className='mx-auto grid max-w-6xl gap-4 px-4 pb-24 sm:px-7'>
			<PageHeader
				title='Rynek'
				description='Umiejętności, o które najczęściej proszą Twoje oferty (bez odrzuconych i ukrytych) – i których brakuje w Twoim CV. Lista uzupełnia się z treści ofert przy sprawdzaniu aktualności.'
			/>
			<SkillGapFiltersBar
				filters={filters}
				onChange={patch => setFilters(f => ({ ...f, ...patch }))}
				onlyMissing={onlyMissing}
				onOnlyMissingChange={setOnlyMissing}
				profiles={profiles}
				keywords={keywords}
			/>
			{report.data ? (
				<>
					<p className='text-sm text-muted-foreground' aria-live='polite'>
						{summary}
					</p>
					{showTable ? (
						<SkillGapTable skills={skills} />
					) : (
						<p className='py-6 text-muted-foreground'>Brak umiejętności do pokazania dla tych filtrów.</p>
					)}
				</>
			) : (
				<PageState error={report.error} />
			)}
		</main>
	);
}
