import type { ReactNode } from 'react';
import { AlarmClock, House, Star } from 'lucide-react';
import { NavLink } from 'react-router';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useFreshCount } from '@/features/offers/api/queries/useFreshCount';
import { offersPath } from '@/features/offers/filters/url';
import type { Filters } from '@/features/offers/types/filters';
import type { Tab } from '@/features/offers/types/status';
import { ScrollStrip } from '@/shared/components/ScrollStrip';
import { cn } from '@/shared/lib/utils';
import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const TABS: [Tab, TextKey, ReactNode?][] = [
	['fresh', 'New'],
	['active', 'To review'],
	['remote', 'Remote', <House key='icon' className='size-3.5' aria-hidden='true' />],
	['starred', 'Starred', <Star key='icon' className='size-3.5' aria-hidden='true' />],
	['interesting', 'Interesting'],
	['applied', 'Applied'],
	['interview', 'Interview'],
	['rejected', 'Rejected'],
	['hidden', 'Hidden'],
	['expired', 'Expired'],
	['all', 'All'],
];

const isAppliedTab = (tab: Tab) => tab === 'applied';

/** Offer status tabs as links (/offers/:tab) – the filters stay, the page goes back to 1. */
export function OfferTabs({ filters }: { filters: Filters }) {
	const st = useMeta().data?.stats;
	const fresh = useFreshCount().data;
	const bs = st?.by_status ?? {};
	const followupCount = st?.followup ?? 0;
	const followupTitle = t('{count} offer waiting for a follow-up|{count} offers waiting for a follow-up', {
		count: followupCount,
	});
	const hasFollowupBadge = (tab: Tab) => isAppliedTab(tab) && followupCount > 0;
	const counts: Record<Tab, number | undefined> = {
		fresh,
		active: st ? st.total - (bs.rejected ?? 0) - (bs.hidden ?? 0) - (bs.expired ?? 0) : undefined,
		remote: st?.remote,
		starred: st?.starred,
		interesting: bs.interesting,
		applied: bs.applied,
		interview: bs.interview,
		rejected: bs.rejected,
		hidden: bs.hidden,
		expired: bs.expired,
		all: st?.total,
	};
	return (
		<nav aria-label={t('Offer status')} className='w-full min-w-0 border-b md:w-auto'>
			<ScrollStrip>
				{TABS.map(([tab, label, icon]) => (
					<li key={tab} className='flex-none'>
						<NavLink
							to={offersPath({ ...filters, status: tab })}
							data-status={tab}
							className={({ isActive }) =>
								cn(
									'-mb-px inline-flex items-center gap-1 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground',
									isActive && 'border-primary font-semibold text-foreground',
								)
							}>
							{icon}
							{t(label)}
							{!!counts[tab] && (
								<span
									className={cn(
										'ml-1 text-xs font-normal text-muted-foreground tabular-nums',
										tab === 'fresh' && 'rounded-full bg-primary px-1.5 text-primary-foreground',
									)}>
									{counts[tab]}
								</span>
							)}
							{hasFollowupBadge(tab) && (
								<span
									className='ml-0.5 inline-flex items-center gap-0.5 rounded-full bg-warn/15 px-1.5 text-xs font-semibold text-warn'
									title={followupTitle}>
									<AlarmClock className='size-3' aria-hidden='true' />
									{followupCount}
								</span>
							)}
						</NavLink>
					</li>
				))}
			</ScrollStrip>
		</nav>
	);
}
