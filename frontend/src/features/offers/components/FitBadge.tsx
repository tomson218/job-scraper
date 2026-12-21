import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { Fit } from '@/features/offers/types/fit';
import { TONE_CLASS, scoreTone } from '@/features/offers/common/scoreTone';
import { t } from '@/shared/translations/translate';

/** CV fit score + a tooltip with what you have and what is missing. */
export function FitBadge({ fit: f, showProfileName }: { fit: Fit; showProfileName: boolean }) {
	const tone = scoreTone(f.score);
	const toneClass = TONE_CLASS[tone];
	const hasTechnologyList = f.matched.length > 0 || f.missing.length > 0;
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					type='button'
					variant='outline'
					size='sm'
					aria-label={t('CV match: {score}% ({name}). Show details', {
						score: f.score,
						name: f.profile_name,
					})}
					className={cn(
						'h-auto cursor-help px-2 py-0.5 text-[12.5px] font-normal whitespace-nowrap text-muted-foreground',
						tone === 'hi' && 'border-primary bg-accent',
					)}>
					<b className={cn('text-[13.5px] tabular-nums', toneClass)}>{f.score}%</b>{' '}
					{showProfileName ? f.profile_name : t('match')}
				</Button>
			</TooltipTrigger>
			<TooltipContent side='left' className='max-w-sm text-left'>
				<dl className='grid grid-cols-[auto_1fr] gap-x-2 gap-y-1'>
					<dt className='font-semibold'>{t('Profile')}</dt>
					<dd className='font-semibold'>{f.profile_name}</dd>
					{f.matched.length > 0 && (
						<>
							<dt>{t('✓ you have')}</dt>
							<dd>{f.matched.join(', ')}</dd>
						</>
					)}
					{f.missing.length > 0 && (
						<>
							<dt>{t('✗ missing')}</dt>
							<dd>{f.missing.join(', ')}</dd>
						</>
					)}
					{!hasTechnologyList && (
						<dd className='col-span-2'>{t('no technology list, so scored from the title and level')}</dd>
					)}
					{f.level && (
						<>
							<dt>{t('offer level')}</dt>
							<dd>{f.level}</dd>
						</>
					)}
					{f.req_years != null && (
						<>
							<dt>{t('experience')}</dt>
							<dd>{t('required {count} years', { count: f.req_years })}</dd>
						</>
					)}
				</dl>
			</TooltipContent>
		</Tooltip>
	);
}
