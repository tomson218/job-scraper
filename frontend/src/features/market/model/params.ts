// Skill gap report filters -> URL parameters (empty values left out).
import type { SkillGapFilters } from '@/features/market/types/skillGaps';

const hasValue = ([, value]: [string, string]) => value !== '' && value !== '0';

export const toSkillGapParams = (f: SkillGapFilters) =>
	new URLSearchParams(
		(
			[
				['days', String(f.days)],
				['keyword', f.keyword],
				['group', f.group],
				['cv', f.cv],
			] as [string, string][]
		).filter(hasValue),
	);
