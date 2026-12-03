import { Check, CircleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { SkillDemand } from '@/features/market/types/skillGaps';

const isMissing = (s: SkillDemand) => !s.in_cv;

function SkillRow({ s }: { s: SkillDemand }) {
	const missing = isMissing(s);
	const barStyle = { width: `${s.share}%` };
	const offersText = `${s.count} (${s.share}%)`;
	return (
		<tr className={cn('border-b', missing && 'bg-warn/5')}>
			<th scope='row' className='py-1.5 pr-3 text-left font-medium'>
				{s.skill}
			</th>
			<td className='w-1/2 py-1.5 pr-3'>
				<span className='block h-2 rounded bg-muted' aria-hidden='true'>
					<span className={cn('block h-2 rounded', missing ? 'bg-warn' : 'bg-primary')} style={barStyle} />
				</span>
			</td>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{offersText}</td>
			<td className='py-1.5'>
				{missing ? (
					<span className='inline-flex items-center gap-1 text-warn'>
						<CircleAlert className='size-4' /> not in CV
					</span>
				) : (
					<span className='inline-flex items-center gap-1 text-muted-foreground'>
						<Check className='size-4' /> you have it
					</span>
				)}
			</td>
		</tr>
	);
}

/** Skills from the most demanded, with a share bar; skills missing from the CV are highlighted. */
export function SkillGapTable({ skills }: { skills: SkillDemand[] }) {
	return (
		<table className='w-full text-sm'>
			<thead>
				<tr className='border-b text-left text-xs text-muted-foreground'>
					<th scope='col' className='py-1.5 pr-3 font-normal'>
						Skill
					</th>
					<th scope='col' className='py-1.5 pr-3 font-normal'>
						How often
					</th>
					<th scope='col' className='py-1.5 pr-3 text-right font-normal'>
						Offers
					</th>
					<th scope='col' className='py-1.5 font-normal'>
						In CV
					</th>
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
