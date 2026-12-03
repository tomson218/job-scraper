// "Open" in the selected offers bar: the selected offers of the current page go to new browser tabs.
import { useCallback } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/shared/components/Confirm';
import { openOffers } from '@/features/offers/lib/openOffers';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferSelection } from '@/features/offers/types/ui';
import { countOf } from '@/shared/common/countOf';

/** From this many tabs, opening them needs a confirmation. */
export const CONFIRM_OPEN_ABOVE = 10;

/** One toast for the blocked tabs – updated in place while they are opened one by one. */
const BLOCKED_TOAST = 'open-selected-blocked';

const POPUPS_HINT =
	'Without permission the browser opens only one tab per click. Allow pop-ups for this site (icon at the right ' +
	'of the address bar) and click Open again – or open the rest one by one:';

const hasHidden = (hidden: number) => hidden > 0;
const hasOffers = (offers: Offer[]) => offers.length > 0;

/** Shows the blocked offers with an "Open next" button – every click is a new user gesture, so one more tab opens. */
function offerBlocked(rest: Offer[]): void {
	if (!hasOffers(rest)) {
		toast.success('All selected offers opened', { id: BLOCKED_TOAST, duration: 4000 });
		return;
	}
	toast.warning(`The browser blocked ${countOf(rest.length, 'tab')}`, {
		id: BLOCKED_TOAST,
		duration: Infinity,
		description: POPUPS_HINT,
		action: {
			label: `Open next (${rest.length} left)`,
			onClick: event => {
				event.preventDefault(); // keep the toast – it is updated with what is left
				const { blocked } = openOffers(rest.slice(0, 1));
				offerBlocked([...blocked, ...rest.slice(1)]);
			},
		},
	});
}

export function useOpenSelected() {
	const confirm = useConfirm();
	return useCallback(
		async (offers: Offer[], selected: OfferSelection) => {
			const shown = offers.filter(o => selected.has(o.uid));
			const hidden = selected.size - shown.length;
			if (!hasOffers(shown)) {
				toast.warning('The selected offers are on other pages of the list – go there to open them');
				return;
			}
			const tooMany = shown.length > CONFIRM_OPEN_ABOVE;
			if (tooMany && !(await confirm(`Open ${countOf(shown.length, 'offer')} in new tabs?`))) return;
			const { opened, blocked } = openOffers(shown);
			if (hasOffers(blocked)) {
				offerBlocked(blocked);
				return;
			}
			const otherPages = hasHidden(hidden) ? ` (${hidden} from other pages skipped)` : '';
			toast.success(`Opened ${countOf(opened, 'offer')}${otherPages}`);
		},
		[confirm],
	);
}
