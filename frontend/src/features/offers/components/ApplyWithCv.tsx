import { Download, ExternalLink, FileText, Send } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cvFileUrl } from '@/features/cv/api/links';
import { cn } from '@/shared/lib/utils';
import type { CvMatch } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';
import { TONE_CLASS, scoreTone } from '@/features/offers/common/scoreTone';

interface Props {
	offer: Offer;
	/** a CV was chosen: open the offer and mark it "Aplikowałem" (applied) with that CV */
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const tone = (score: CvMatch['score']) => TONE_CLASS[scoreTone(score)];

/** "Aplikuj" (apply): CVs from the best matching, downloading the file and applying with one click. */
export function ApplyWithCv({ offer, onApply }: Props) {
	const ranking = offer.cv_ranking ?? [];
	if (!ranking.length) return null;
	const best = ranking[0];

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button
					variant='outline'
					size='sm'
					className='border-primary/60'
					aria-label={`Apply – best CV: ${best.profile_name}`}>
					<Send /> Apply
					<span className='text-xs font-normal text-muted-foreground'>
						{best.profile_name} <b className={cn('tabular-nums', tone(best.score))}>{best.score}%</b>
					</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent align='end' className='w-80'>
				<header className='mb-2'>
					<h4 className='text-sm font-semibold'>Which CV to send?</h4>
					<p className='text-xs text-muted-foreground'>From the best match for this offer</p>
				</header>
				<ol className='grid gap-1.5' aria-label='CV profiles from the best'>
					{ranking.map((cv, i) => (
						<li
							key={cv.profile}
							className={cn(
								'flex items-center gap-2 rounded-lg border p-2',
								i === 0 && 'border-primary bg-accent/50',
							)}>
							<FileText className='size-4 shrink-0 text-muted-foreground' />
							<span className='min-w-0 flex-1'>
								<span className='block truncate text-sm font-medium'>{cv.profile_name}</span>
								<span className='text-xs text-muted-foreground'>
									match{' '}
									<data value={cv.score} className={cn('font-semibold tabular-nums', tone(cv.score))}>
										{cv.score}%
									</data>
									{i === 0 && <Badge className='ml-1.5 h-4 px-1 text-[10px]'>best</Badge>}
								</span>
							</span>
							{cv.has_file ? (
								<Button variant='ghost' size='icon-sm' asChild>
									<a
										href={cvFileUrl(cv.profile)}
										download
										aria-label={`Download CV file ${cv.profile_name}`}
										title='Download CV file'>
										<Download />
									</a>
								</Button>
							) : (
								<span className='text-[11px] text-muted-foreground' title='Upload a file in My CVs'>
									no file
								</span>
							)}
							<Button
								size='icon-sm'
								aria-label={`Apply with CV ${cv.profile_name}`}
								title='Open the offer and mark it "Applied" with this CV'
								onClick={() => onApply(offer, cv)}>
								<ExternalLink />
							</Button>
						</li>
					))}
				</ol>
			</PopoverContent>
		</Popover>
	);
}
