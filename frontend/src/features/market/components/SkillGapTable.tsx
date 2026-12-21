import { Check, CircleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { SkillDemand } from '@/features/market/types/skillGaps';
import { t } from '@/shared/translations/translate';

const isMissing = (s: SkillDemand) => !s.in_cv;

function SkillRow({ s }: { s: SkillDemand }) {
	const missing = isMissing(s);
	const barStyle = { width: `${s.share}%` };
	const offersText = `${s.count} (${s.share}%)`;
	return (
		<tr className={cn('border-b', missing && 'bg-warn/5')}>
			<th scope='row'>{s.skill}</th>
			<td className='w-1/2'>
				<span className='block h-2 rounded bg-muted' aria-hidden='true'>
					<span className={cn('block h-2 rounded', missing ? 'bg-warn' : 'bg-primary')} style={barStyle} />
				</span>
			</td>
			<td className='num'>{offersText}</td>
			<td>
				{missing ? (
					<span className='inline-flex items-center gap-1 text-warn'>
						<CircleAlert className='size-4' /> {t('not in CV')}
					</span>
				) : (
					<span className='inline-flex items-center gap-1 text-muted-foreground'>
						<Check className='size-4' /> {t('you have it')}
					</span>
				)}
			</td>
		</tr>
	);
}

/** Skills from the most demanded, with a share bar; skills missing from the CV are highlighted. */
export function SkillGapTable({ skills }: { skills: SkillDemand[] }) {
	return (
		<table className='data-table'>
			<thead>
				<tr className='border-b text-left text-xs text-muted-foreground'>
					<th scope='col'>{t('Skill')}</th>
					<th scope='col'>{t('How often')}</th>
					<th scope='col' className='num'>
						{t('Offers')}
					</th>
					<th scope='col'>{t('In CV')}</th>
				</tr>
			</thead>
			<tbody>
				{skills.map(s => (
					<SkillRow key={s.skill} s={s} />
				))}
			</tbody>
		</table>
	);
}
