import { useState } from 'react';
import { Download, ExternalLink, FilePen, FileText, Send } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cvFileUrl } from '@/features/cv/api/links';
import { TailorCvDialog } from '@/features/cv/components/TailorCvDialog';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { cn } from '@/shared/lib/utils';
import type { CvMatch } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';
import { TONE_CLASS, scoreTone } from '@/features/offers/common/scoreTone';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	/** a CV was chosen: open the offer and mark it "Aplikowałem" (applied) with that CV */
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const tone = (score: CvMatch['score']) => TONE_CLASS[scoreTone(score)];
const hasSkills = (skills: CvMatch['matched']) => skills.length > 0;

/** "Have: SQL, Python" / "Missing: Power BI" lines of one CV (only those with skills). */
function skillLines(cv: CvMatch): { label: string; skills: string; className: string }[] {
	const lines = [
		{ label: t('Have'), list: cv.matched, className: 'text-foreground' },
		{ label: t('Missing'), list: cv.missing, className: 'text-amber-700 dark:text-amber-400' },
	];
	return lines
		.filter(line => hasSkills(line.list))
		.map(line => ({ label: line.label, skills: line.list.join(', '), className: line.className }));
}

/** "Apply": CVs from the best matching, downloading the file, a CV tailored to the offer and applying with one click. */
export function ApplyWithCv({ offer, onApply }: Props) {
	const [open, setOpen] = useState(false);
	const [tailorWith, setTailorWith] = useState<CvProfile['id'] | null>(null);
	const ranking = offer.cv_ranking ?? [];
	if (!ranking.length) return null;
	const best = ranking[0];

	const startTailoring = (profile: CvProfile['id']) => {
		setOpen(false);
		setTailorWith(profile);
	};

	return (
		<>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<Button
						variant='outline'
						size='sm'
						className='border-primary/60'
						aria-label={t('Apply – best CV: {name}', { name: best.profile_name })}>
						<Send /> {t('Apply')}
						<span className='text-xs font-normal text-muted-foreground'>
							{best.profile_name} <b className={cn('tabular-nums', tone(best.score))}>{best.score}%</b>
						</span>
					</Button>
				</PopoverTrigger>
				<PopoverContent align='end' className='w-96'>
					<header className='mb-2'>
						<h4 className='text-sm font-semibold'>{t('Which CV to send?')}</h4>
						<p className='text-hint'>{t('From the best match for this offer')}</p>
					</header>
					<ol className='stack-xs' aria-label={t('CV profiles from the best')}>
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
									<span className='text-hint'>
										{t('match')}{' '}
										<data
											value={cv.score}
											className={cn('font-semibold tabular-nums', tone(cv.score))}>
											{cv.score}%
										</data>
										{i === 0 && <Badge className='ml-1.5 h-4 px-1 text-[10px]'>{t('best')}</Badge>}
									</span>
									{skillLines(cv).map(line => (
										<span
											key={line.label}
											className='block text-[11px] leading-snug text-muted-foreground'>
											{line.label}: <span className={line.className}>{line.skills}</span>
										</span>
									))}
								</span>
								{cv.has_file ? (
									<Button variant='ghost' size='icon-sm' asChild>
										<a
											href={cvFileUrl(cv.profile)}
											download
											aria-label={t('Download CV file {name}', { name: cv.profile_name })}
											title={t('Download CV file')}>
											<Download />
										</a>
									</Button>
								) : (
									<span
										className='text-[11px] text-muted-foreground'
										title={t('Upload a file in My CVs')}>
										{t('no file')}
									</span>
								)}
								<Button
									variant='ghost'
									size='icon-sm'
									aria-label={t('Tailor CV {name} for this offer', { name: cv.profile_name })}
									title={t('Make a CV for this offer (Word file)')}
									onClick={() => startTailoring(cv.profile)}>
									<FilePen />
								</Button>
								<Button
									size='icon-sm'
									aria-label={t('Apply with CV {name}', { name: cv.profile_name })}
									title={t('Open the offer and mark it "Applied" with this CV')}
									onClick={() => onApply(offer, cv)}>
									<ExternalLink />
								</Button>
							</li>
						))}
					</ol>
				</PopoverContent>
			</Popover>
			{tailorWith !== null && (
				<TailorCvDialog offer={offer} profileId={tailorWith} onClose={() => setTailorWith(null)} />
			)}
		</>
	);
}
