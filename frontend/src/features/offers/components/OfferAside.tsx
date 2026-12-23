import { FitBadge } from '@/features/offers/components/FitBadge';
import { MissingSkills } from '@/features/offers/components/MissingSkills';
import { SalaryComparison } from '@/features/offers/components/SalaryComparison';
import { salaryLabel } from '@/features/offers/lib/format';
import { shownFit } from '@/features/offers/lib/shownFit';
import { ago, dateTime } from '@/shared/lib/format';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	showProfileName: boolean;
}

const isCheckFailed = (o: Offer) => o.alive === 'unknown';

function describeDates(o: Offer): string {
	const published = o.published_at ? `${t('Published: {when}', { when: dateTime(o.published_at) })}\n` : '';
	const ended = o.expired_at ? `\n${t('Ended: {when}', { when: dateTime(o.expired_at) })}` : '';
	return `${published}${checkDates(o)}${ended}`;
}

function checkDates(o: Offer): string {
	const found = t('Found: {when}', { when: dateTime(o.first_seen) });
	if (!o.alive_checked) return found;
	const failure = isCheckFailed(o) ? ` (${o.alive_note || t('failed')})` : '';
	return `${found}\n${t('Checked online: {when}', { when: dateTime(o.alive_checked) })}${failure}`;
}

/** Right column of an offer: CV match, missing skills, salary and dates. */
export function OfferAside({ offer: o, showProfileName }: Props) {
	const sal = salaryLabel(o);
	const shownDate = o.published_at || o.first_seen;
	const whenTitle = describeDates(o);
	// without a chosen CV the badge shows the best profile – hovering it lists the missing skills of any offer; its
	// name (the same on most cards) shows only when the list is matched against "best CV"
	const fit = shownFit(o);
	return (
		<aside
			className='col-start-2 flex flex-col items-start gap-1 md:col-start-auto md:min-w-48 md:items-end'
			aria-label={t('Offer summary')}>
			{fit && <FitBadge fit={fit} showProfileName={showProfileName} />}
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
				{o.expired_at && (
					<>
						{t(' · ended')} <time dateTime={o.expired_at}>{ago(o.expired_at)}</time>
					</>
				)}
			</span>
		</aside>
	);
}
