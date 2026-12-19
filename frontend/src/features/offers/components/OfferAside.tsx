import {
	CalendarClock,
	Check,
	ExternalLink,
	EyeOff,
	FileText,
	History,
	Link2,
	NotebookPen,
	Pencil,
	Search,
	Star,
	ThumbsUp,
	X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { ActionButton } from '@/features/offers/components/ActionButton';
import { ApplyWithCv } from '@/features/offers/components/ApplyWithCv';
import { FitBadge } from '@/features/offers/components/FitBadge';
import { MissingSkills } from '@/features/offers/components/MissingSkills';
import { BlockCompanyButton } from '@/features/offers/components/BlockCompanyButton';
import { SalaryComparison } from '@/features/offers/components/SalaryComparison';
import { salaryLabel } from '@/features/offers/lib/format';
import { shownFit } from '@/features/offers/lib/shownFit';
import { ago, dateTime } from '@/shared/lib/format';
import type { OfferAction } from '@/features/offers/types/actions';
import type { CvMatch } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/i18n/translate';

interface Props {
	offer: Offer;
	showProfileName: boolean;
	act: (action: OfferAction) => () => void;
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const hasSavedText = (o: Offer) => !!o.has_text;
const hasHistory = (o: Offer) => !!o.status_changed;
const canPlanInterview = (o: Offer) => ['applied', 'interview'].includes(o.status);
const hasCompany = (o: Offer) => !!o.company;
const isCheckFailed = (o: Offer) => o.alive === 'unknown';

/** Search engine: the offer on the employer’s careers site (when the job board gave no link). */
const employerSearchUrl = (o: Offer) =>
	'https://www.google.com/search?q=' + encodeURIComponent(`"${o.company ?? ''}" ${o.title} careers job`);

function describeDates(o: Offer): string {
	const found = t('Found: {when}', { when: dateTime(o.first_seen) });
	if (!o.alive_checked) return found;
	const failure = isCheckFailed(o) ? ` (${o.alive_note || t('failed')})` : '';
	return `${found}\n${t('Checked online: {when}', { when: dateTime(o.alive_checked) })}${failure}`;
}

/** Right column of an offer: CV match, salary, dates, applying and the offer actions. */
export function OfferAside({ offer: o, showProfileName, act, onApply }: Props) {
	const sal = salaryLabel(o);
	const shownDate = o.published_at || o.first_seen;
	const whenTitle = describeDates(o);
	const showText = hasSavedText(o);
	const showInterview = canPlanInterview(o);
	const showHistory = hasHistory(o);
	const hasEmployerUrl = !!o.company_url;
	// the employer link is shared by every account – only an admin changes it
	const admin = useIsAdmin();
	const canSearchEmployer = hasCompany(o) && !hasEmployerUrl;
	// without a chosen CV the badge shows the best profile – hovering it lists the missing skills of any offer
	const fit = shownFit(o);
	const isBestProfile = !o.fit;
	return (
		<aside
			className='col-start-2 flex flex-col items-start gap-1.5 md:col-start-auto md:min-w-48 md:items-end'
			aria-label={t('Details and actions')}>
			{fit && <FitBadge fit={fit} showProfileName={showProfileName || isBestProfile} />}
			{o.fit && <MissingSkills fit={o.fit} />}
			{sal.main ? (
				<data
					value={o.salary_month_min ?? ''}
					className='font-semibold whitespace-nowrap tabular-nums'
					title={sal.orig}>
					{sal.main}
				</data>
			) : (
				<span className='text-subtle'>{t('no salary')}</span>
			)}
			{o.salary_compare && <SalaryComparison compare={o.salary_compare} />}
			<span className='text-hint' title={whenTitle}>
				{o.published_at ? t('published') : t('found')} <time dateTime={shownDate}>{ago(shownDate)}</time>
				{o.alive === 'ok' && t(' · ✓ online')}
			</span>
			<ApplyWithCv offer={o} onApply={onApply} />
			{hasEmployerUrl && (
				<span className='flex gap-1'>
					<Button variant='outline' size='sm' asChild>
						<a
							href={o.company_url ?? ''}
							target='_blank'
							rel='noopener noreferrer'
							title={t('Offer / form on the employer’s site')}>
							<ExternalLink /> {t('Apply at employer')}
						</a>
					</Button>
					{admin && (
						<ActionButton
							on={false}
							label={t('Change the link to the employer’s site')}
							onClick={act('company_link')}>
							<Link2 />
						</ActionButton>
					)}
				</span>
			)}
			{canSearchEmployer && (
				<span className='flex items-center gap-2 text-xs'>
					<a
						className='inline-flex items-center gap-1 text-muted-foreground hover:underline'
						href={employerSearchUrl(o)}
						target='_blank'
						rel='noopener noreferrer'
						title={t('Search for this offer on the employer’s careers site')}>
						<Search className='size-3' /> {t('search at employer')}
					</a>
					{admin && (
						<Button variant='link' size='sm' className='h-auto p-0 text-xs' onClick={act('company_link')}>
							{t('add link')}
						</Button>
					)}
				</span>
			)}
			{o.company && <BlockCompanyButton company={o.company} />}
			<menu className='flex gap-1' aria-label={t('Offer actions')}>
				<li>
					<ActionButton
						on={!!o.starred}
						label={t('Starred')}
						onClick={act('star')}
						className={o.starred ? 'border-star text-star bg-transparent!' : ''}>
						<Star className={o.starred ? 'fill-current' : ''} />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={o.status === 'interesting'} label={t('Interesting')} onClick={act('interesting')}>
						<ThumbsUp />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={o.status === 'applied'} label={t('Applied')} onClick={act('applied')} wide>
						<Check /> {t('Applied')}
					</ActionButton>
				</li>
				<li>
					<ActionButton
						on={o.status === 'rejected'}
						label={t('Reject (not for me)')}
						onClick={act('rejected')}>
						<X />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={o.status === 'hidden'} label={t('Hide')} onClick={act('hidden')}>
						<EyeOff />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={false} label={t('Note')} onClick={act('note')}>
						<NotebookPen />
					</ActionButton>
				</li>
				{showInterview && (
					<li>
						<ActionButton on={!!o.interview_at} label={t('Interview date')} onClick={act('interview_date')}>
							<CalendarClock />
						</ActionButton>
					</li>
				)}
				{showHistory && (
					<li>
						<ActionButton on={false} label={t('History')} onClick={act('history')}>
							<History />
						</ActionButton>
					</li>
				)}
				{showText && (
					<li>
						<ActionButton on={false} label={t('Offer text (saved)')} onClick={act('text')}>
							<FileText />
						</ActionButton>
					</li>
				)}
				{admin && (
					<li>
						<ActionButton on={false} label={t('Edit offer')} onClick={act('edit_offer')}>
							<Pencil />
						</ActionButton>
					</li>
				)}
			</menu>
		</aside>
	);
}
