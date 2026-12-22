import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useConfirm } from '@/shared/components/Confirm';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { invalidateOfferData } from '@/features/offers/api/keys';
import { bulkUpdate, useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useKeepOfferText } from '@/features/offers/hooks/useKeepOfferText';
import { useOpenSelected } from '@/features/offers/hooks/useOpenSelected';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import { previousStates } from '@/features/offers/lib/previousStates';
import { useAddToSection } from '@/features/sections/api/mutations/useAddToSection';
import { useRemoveFromSection } from '@/features/sections/api/mutations/useRemoveFromSection';
import type { BulkAction } from '@/features/offers/types/actions';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferSelection } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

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
	/** opens the "new section" dialog for these offers */
	setNewSectionFor: (uids: Offer['uid'][]) => void;
}

/** Actions of the selected offers bar. */
export function useBulkActions({
	offers,
	selected,
	allMatching,
	clearSelection,
	setNoteForMany,
	setNewSectionFor,
}: Options) {
	const qc = useQueryClient();
	const confirm = useConfirm();
	const bulk = useBulkUpdate();
	const alive = useStartAlive();
	const keepText = useKeepOfferText();
	const openSelected = useOpenSelected();
	const addToSection = useAddToSection();
	const removeFromSection = useRemoveFromSection();
	const sectionDone = (message: (count: number) => string) => ({
		onSuccess: (r: { updated: number }) => {
			toast.success(message(r.updated));
			clearSelection();
		},
		onError: (e: Error) => toast.error(e.message),
	});

	const onBulk = async (a: BulkAction) => {
		const uids = [...selected];
		if (a.type === 'clear') return clearSelection();
		if (!uids.length) return;
		if (a.type === 'open') return openSelected(offers, selected);
		if (a.type === 'note') return setNoteForMany(uids);
		if (a.type === 'new_section') return setNewSectionFor(uids);
		if (a.type === 'section') {
			return addToSection.mutate(
				{ sectionId: a.sectionId, uids },
				sectionDone(count =>
					t('Added {count} offer to the section|Added {count} offers to the section', { count }),
				),
			);
		}
		if (a.type === 'unsection') {
			return removeFromSection.mutate(
				{ sectionId: a.sectionId, uids },
				sectionDone(count =>
					t('Took {count} offer out of the section|Took {count} offers out of the section', { count }),
				),
			);
		}
		if (a.type === 'alive') {
			return alive.mutate(uids, {
				onSuccess: r => {
					if (!r.started) return void toast.warning(t('Another task is running. Try again in a moment'));
					toast(
						t('Checking {count} offer…|Checking {count} offers…', {
							count: Math.min(uids.length, MAX_ALIVE_UIDS),
						}),
					);
				},
			});
		}
		if (
			a.type === 'move' &&
			(a.status === 'rejected' || a.status === 'hidden') &&
			uids.length > CONFIRM_ABOVE &&
			!(await confirm(
				t('Move {count} offer to "{status}"?|Move {count} offers to "{status}"?', {
					count: uids.length,
					status: t(STATUS_LABEL[a.status]),
				}),
				allMatching ? t('Applies to all offers matching the filters, also on other pages.') : undefined,
			))
		)
			return;
		const body = bulkBody(a);
		const before = previousStates(offers, uids);
		const undo = () =>
			Promise.all(before.map(([state, group]) => bulkUpdate({ ...state, uids: group })))
				.then(() => toast.success(t('Change undone')))
				.catch((e: Error) => toast.error(e.message))
				.finally(() => invalidateOfferData(qc));
		bulk.mutate(
			{ ...body, uids },
			{
				onSuccess: r => {
					const message =
						a.type === 'move'
							? t('Moved {count} offer to "{status}"|Moved {count} offers to "{status}"', {
									count: r.updated,
									status: t(STATUS_LABEL[a.status]),
								})
							: t('Changed {count} offer|Changed {count} offers', { count: r.updated });
					// Undo only when every changed offer is on this page – their earlier state is known
					toast.success(message, before.length ? { action: { label: t('Undo'), onClick: undo } } : undefined);
					clearSelection();
					keepText(uids, 'status' in body ? body.status : undefined);
				},
				onError: e => toast.error(e.message),
			},
		);
	};

	const busy = bulk.isPending || addToSection.isPending || removeFromSection.isPending;
	return { onBulk, busy };
}
