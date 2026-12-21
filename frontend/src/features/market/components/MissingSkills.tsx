import type { SkillDemand } from '@/features/market/types/skillGaps';
import { t } from '@/shared/translations/translate';

interface Props {
	/** the most demanded skills missing from the CV, most demanded first */
	skills: SkillDemand[];
	/** the chosen job categories by name, '' = all offers */
	role: string;
}

const hasSkills = (skills: SkillDemand[]) => skills.length > 0;

/** "Learn first" – the skills the offers (of one role) ask for most often that the CV lacks. */
export function MissingSkills({ skills, role }: Props) {
	const heading =
		role === ''
			? t('Learn first – most demanded in your offers, missing from your CV')
			: t('Learn first – most demanded in {role} offers, missing from your CV', { role });
	return (
		<section className='stack-sm' aria-label={t('Learn first')}>
			<h2 className='text-sm font-semibold'>{heading}</h2>
			{hasSkills(skills) ? (
				<ol className='flex flex-wrap gap-2'>
					{skills.map(s => (
						<li key={s.skill} className='rounded-md border border-warn/40 bg-warn/5 px-2 py-1 text-sm'>
							{s.skill}{' '}
							<span className='text-muted-foreground'>
								· {t('{share}% of offers', { share: s.share })}
							</span>
						</li>
					))}
				</ol>
			) : (
				<p className='text-muted-foreground'>{t('Your CV covers every skill these offers ask for.')}</p>
			)}
		</section>
	);
}
