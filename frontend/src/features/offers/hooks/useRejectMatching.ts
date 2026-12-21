import { toast } from 'sonner';
import { useConfirm } from '@/shared/components/Confirm';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import type { Filters } from '@/features/offers/types/filters';
import { t } from '@/shared/translations/translate';

/**
 * Moves every offer matching the filters (all pages) to rejected, after a confirmation.
 * `question(total)` is the confirmation text, e.g. "Reject 12 offers from: Backend?".
 */
export function useRejectMatching(question: (total: number) => string) {
	const confirm = useConfirm();
	const bulk = useBulkUpdate();
	const fetchUids = useFetchMatchingUids();

	const reject = async (f: Filters) => {
		try {
			const { uids, total } = await fetchUids(f);
			if (!total) return void toast(t('Nothing to reject'));
			const sure = await confirm(
				question(total),
				t('Applies to all offers matching the current filters and tab, also on other pages.'),
			);
			if (!sure) return;
			bulk.mutate(
				{ uids, status: 'rejected' },
				{
					onSuccess: r =>
						toast.success(t('Rejected {count} offer|Rejected {count} offers', { count: r.updated })),
					onError: e => toast.error(e.message),
				},
			);
		} catch (e) {
			toast.error(t('Could not load the offer list: {message}', { message: (e as Error).message }));
		}
	};

	return { reject, isPending: bulk.isPending };
}
