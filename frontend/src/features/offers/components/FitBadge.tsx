import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { Fit } from '@/features/offers/types/fit';
import { TONE_CLASS, scoreTone } from '@/features/offers/common/scoreTone';

/** CV fit score + a tooltip with what you have and what is missing. */
export function FitBadge({ fit: f, showProfileName }: { fit: Fit; showProfileName: boolean }) {
	const tone = scoreTone(f.score);
	const toneClass = TONE_CLASS[tone];
	const hasTechnologyList = f.matched.length > 0 || f.missing.length > 0;
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type='button'
					aria-label={`CV match: ${f.score}% (${f.profile_name}) – details`}
					className={cn(
						'cursor-help rounded-md border px-2 py-0.5 text-[12.5px] whitespace-nowrap text-muted-foreground',
						tone === 'hi' && 'border-primary bg-accent',
					)}>
					<b className={cn('text-[13.5px] tabular-nums', toneClass)}>{f.score}%</b>{' '}
					{showProfileName ? f.profile_name : 'match'}
				</button>
			</TooltipTrigger>
			<TooltipContent side='left' className='max-w-sm text-left'>
				<dl className='grid grid-cols-[auto_1fr] gap-x-2 gap-y-1'>
					<dt className='font-semibold'>Profile</dt>
					<dd className='font-semibold'>{f.profile_name}</dd>
					{f.matched.length > 0 && (
						<>
							<dt>✓ you have</dt>
							<dd>{f.matched.join(', ')}</dd>
						</>
					)}
					{f.missing.length > 0 && (
						<>
							<dt>✗ missing</dt>
							<dd>{f.missing.join(', ')}</dd>
						</>
					)}
					{!hasTechnologyList && (
						<dd className='col-span-2'>no technology list – scored from the title and level</dd>
					)}
					{f.level && (
						<>
							<dt>offer level</dt>
							<dd>{f.level}</dd>
						</>
					)}
					{f.req_years != null && (
						<>
							<dt>experience</dt>
							<dd>required {f.req_years} years</dd>
						</>
					)}
				</dl>
			</TooltipContent>
		</Tooltip>
	);
}
