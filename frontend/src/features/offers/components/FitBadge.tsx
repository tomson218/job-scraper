import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { Fit } from '@/features/offers/types/fit';

/** CV fit score + a tooltip with what you have and what is missing. */
export function FitBadge({ fit: f, showProfileName }: { fit: Fit; showProfileName: boolean }) {
	const tone = f.score >= 70 ? 'hi' : f.score >= 45 ? 'mid' : 'lo';
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type='button'
					aria-label={`Dopasowanie do CV: ${f.score}% (${f.profile_name}) – szczegóły`}
					className={cn(
						'cursor-help rounded-md border px-2 py-0.5 text-[12.5px] whitespace-nowrap text-muted-foreground',
						tone === 'hi' && 'border-primary bg-accent',
					)}>
					<b
						className={cn(
							'text-[13.5px] tabular-nums',
							tone === 'hi' ? 'text-primary' : tone === 'mid' ? 'text-star' : 'text-muted-foreground',
						)}>
						{f.score}%
					</b>{' '}
					{showProfileName ? f.profile_name : 'dopasowania'}
				</button>
			</TooltipTrigger>
			<TooltipContent side='left' className='max-w-sm text-left'>
				<dl className='grid grid-cols-[auto_1fr] gap-x-2 gap-y-1'>
					<dt className='font-semibold'>Profil</dt>
					<dd className='font-semibold'>{f.profile_name}</dd>
					{f.matched.length > 0 && (
						<>
							<dt>✓ masz</dt>
							<dd>{f.matched.join(', ')}</dd>
						</>
					)}
					{f.missing.length > 0 && (
						<>
							<dt>✗ brakuje</dt>
							<dd>{f.missing.join(', ')}</dd>
						</>
					)}
					{!f.matched.length && !f.missing.length && (
						<dd className='col-span-2'>brak listy technologii – liczone z tytułu i poziomu</dd>
					)}
					{f.level && (
						<>
							<dt>poziom oferty</dt>
							<dd>{f.level}</dd>
						</>
					)}
					{f.req_years != null && (
						<>
							<dt>doświadczenie</dt>
							<dd>wymagane {f.req_years} lat</dd>
						</>
					)}
				</dl>
			</TooltipContent>
		</Tooltip>
	);
}
