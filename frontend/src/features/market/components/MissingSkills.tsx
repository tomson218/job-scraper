import type { SkillDemand } from '@/features/market/types/skillGaps';

interface Props {
	/** the most demanded skills missing from the CV, most demanded first */
	skills: SkillDemand[];
	/** chosen job title group, '' = all offers */
	role: string;
}

const hasSkills = (skills: SkillDemand[]) => skills.length > 0;

/** "Learn first" – the skills the offers (of one role) ask for most often that the CV lacks. */
export function MissingSkills({ skills, role }: Props) {
	const scope = role === '' ? 'your offers' : `${role} offers`;
	const heading = `Learn first – most demanded in ${scope}, missing from your CV`;
	return (
		<section className='stack-sm' aria-label='Learn first'>
			<h2 className='text-sm font-semibold'>{heading}</h2>
			{hasSkills(skills) ? (
				<ol className='flex flex-wrap gap-2'>
					{skills.map(s => (
						<li key={s.skill} className='rounded-md border border-warn/40 bg-warn/5 px-2 py-1 text-sm'>
							{s.skill} <span className='text-muted-foreground'>· {s.share}% of offers</span>
						</li>
					))}
				</ol>
			) : (
				<p className='text-muted-foreground'>Your CV covers every skill these offers ask for.</p>
			)}
		</section>
	);
}
