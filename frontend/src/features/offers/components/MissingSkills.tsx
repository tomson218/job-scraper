import { Link } from 'react-router';
import type { Fit } from '@/features/offers/types/fit';
import { t } from '@/shared/translations/translate';

/** How many skills are listed before "+N more". */
const SHOWN = 4;

const hasMissing = (fit: Fit) => fit.missing.length > 0;
const hasMore = (count: number) => count > 0;

/** The skills the offer asks for that the CV profile lacks, with a link to the Market view of that profile. */
export function MissingSkills({ fit }: { fit: Fit }) {
	if (!hasMissing(fit)) return null;
	const names = fit.missing.slice(0, SHOWN).join(', ');
	const rest = fit.missing.length - SHOWN;
	const more = hasMore(rest) ? ` ${t('+{count} more', { count: rest })}` : '';
	const target = `/market?cv=${encodeURIComponent(fit.profile)}`;
	return (
		<p className='max-w-56 text-xs text-pretty text-muted-foreground md:text-right'>
			{t('Missing:')} <span className='text-foreground'>{names}</span>
			{more}{' '}
			<Link className='underline underline-offset-2' to={target} title={t('Skill gap report for this CV')}>
				{t('Skill gap')}
			</Link>
		</p>
	);
}
