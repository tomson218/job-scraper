import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader, PageState } from '@/shared/components/Page';
import { categoryLabels } from '@/shared/common/categories';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { LabeledKey } from '@/features/meta/types/meta';
import { useSkillGaps } from '@/features/market/api/queries/useSkillGaps';
import { SalarySection } from '@/features/market/components/SalarySection';
import { MissingSkills } from '@/features/market/components/MissingSkills';
import { SkillGapFiltersBar } from '@/features/market/components/SkillGapFiltersBar';
import { SkillGapTable } from '@/features/market/components/SkillGapTable';
import type { SkillDemand, SkillGapFilters } from '@/features/market/types/skillGaps';
import { t } from '@/shared/translations/translate';

const DEFAULT_FILTERS: SkillGapFilters = { days: 30, keyword: '', categories: [], cv: '' };

const isMissing = (s: SkillDemand) => !s.in_cv;
const hasSkills = (skills: SkillDemand[]) => skills.length > 0;

/** The /market view – which skills your offers ask for most often and which of them your CV lacks. */
export function MarketPage() {
	const { data: meta } = useMeta();
	const [search] = useSearchParams();
	// "?cv=<profile>" – the link from an offer's missing skills
	const [filters, setFilters] = useState<SkillGapFilters>(() => ({ ...DEFAULT_FILTERS, cv: search.get('cv') ?? '' }));
	const [onlyMissing, setOnlyMissing] = useState(false);
	const report = useSkillGaps(filters);

	const profiles: LabeledKey[] = (meta?.cv_profiles ?? []).map(p => [p.id, p.name]);
	const keywords = meta?.keywords ?? [];
	const tree = meta?.categories ?? [];
	const role = categoryLabels(tree, filters.categories);
	const allSkills = report.data?.skills ?? [];
	const missingSkills = allSkills.filter(isMissing);
	const skills = onlyMissing ? missingSkills : allSkills;
	const counted = t('Counted {count} active offer|Counted {count} active offers', {
		count: report.data?.offers ?? 0,
	});
	const missingText = t('missing from CV: {missing} of {all} most frequent skills', {
		missing: missingSkills.length,
		all: allSkills.length,
	});
	const summary = `${counted} · ${missingText}`;
	const showTable = hasSkills(skills);

	return (
		<main className='page stack'>
			<PageHeader
				title={t('Market')}
				description={t(
					'Skills your offers ask for most often (without rejected and hidden ones) – and which your CV lacks. The list fills in from the offer pages during the "still online" check.',
				)}
			/>
			<SkillGapFiltersBar
				filters={filters}
				onChange={patch => setFilters(f => ({ ...f, ...patch }))}
				onlyMissing={onlyMissing}
				onOnlyMissingChange={setOnlyMissing}
				profiles={profiles}
				keywords={keywords}
				categories={tree}
			/>
			{report.data ? (
				<>
					<p className='text-subtle' aria-live='polite'>
						{summary}
					</p>
					<MissingSkills skills={report.data.missing} role={role} />
					{showTable ? (
						<SkillGapTable skills={skills} />
					) : (
						<p className='py-6 text-muted-foreground'>{t('No skills to show for these filters.')}</p>
					)}
				</>
			) : (
				<PageState error={report.error} />
			)}
			<SalarySection />
		</main>
	);
}
