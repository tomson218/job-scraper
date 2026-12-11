import { toast } from 'sonner';
import { useConfirm } from '@/shared/components/Confirm';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useKeepOfferText } from '@/features/offers/hooks/useKeepOfferText';
import { useOpenSelected } from '@/features/offers/hooks/useOpenSelected';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import { countOf } from '@/shared/common/countOf';
import type { BulkAction } from '@/features/offers/types/actions';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferSelection } from '@/features/offers/types/ui';

/** From this many offers, moving them to rejected / hidden needs a confirmation. */
const CONFIRM_ABOVE = 20;

/** The PATCH body of a bulk star / unstar / move action. */
function bulkBody(a: Extract<BulkAction, { type: 'star' | 'unstar' | 'move' }>) {
	if (a.type === 'star') return { starred: 1 };
	if (a.type === 'unstar') return { starred: 0 };
	return { status: a.status };
}

interface Options {
	offers: Offer[];
	selected: OfferSelection;
	allMatching: boolean;
	clearSelection: () => void;
	/** opens the "add note" dialog for these offers */
	setNoteForMany: (uids: Offer['uid'][]) => void;
}

/** Actions of the selected offers bar. */
export function useBulkActions({ offers, selected, allMatching, clearSelection, setNoteForMany }: Options) {
	const confirm = useConfirm();
	const bulk = useBulkUpdate();
	const alive = useStartAlive();
	const keepText = useKeepOfferText();
	const openSelected = useOpenSelected();

	const onBulk = async (a: BulkAction) => {
		const uids = [...selected];
		if (a.type === 'clear') return clearSelection();
		if (!uids.length) return;
		if (a.type === 'open') return openSelected(offers, selected);
		if (a.type === 'note') return setNoteForMany(uids);
		if (a.type === 'alive') {
			return alive.mutate(uids, {
				onSuccess: r => {
					if (!r.started) return void toast.warning('Another task is running – try again in a moment');
					toast(`Checking ${countOf(Math.min(uids.length, MAX_ALIVE_UIDS), 'offer')}…`);
				},
			});
		}
		if (
			a.type === 'move' &&
			(a.status === 'rejected' || a.status === 'hidden') &&
			uids.length > CONFIRM_ABOVE &&
			!(await confirm(
				`Move ${countOf(uids.length, 'offer')} to "${STATUS_LABEL[a.status]}"?`,
				allMatching ? 'Applies to all offers matching the filters, also on other pages.' : undefined,
			))
		)
			return;
		const body = bulkBody(a);
		bulk.mutate(
			{ ...body, uids },
			{
				onSuccess: r => {
					toast.success(`Changed ${countOf(r.updated, 'offer')}`);
					clearSelection();
					keepText(uids, 'status' in body ? body.status : undefined);
				},
				onError: e => toast.error(e.message),
			},
		);
	};

	return { onBulk, busy: bulk.isPending };
}
