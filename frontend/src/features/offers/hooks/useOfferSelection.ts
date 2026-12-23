import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import { toParams } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferPickHandler, OfferSelection } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

/** Selected offers: single, Shift+click range, or all matching the filters. */
export function useOfferSelection(filters: Filters, offers: Offer[]) {
	const fetchMatchingUids = useFetchMatchingUids();
	// `selected` may contain offers from many pages ("select all matching"); a page change does not clear it,
	// a filter change does (paramsKey does not contain the page number).
	const [selected, setSelected] = useState<OfferSelection>(new Set());
	/** "all matching the filters" are selected (from the server, from all pages) */
	const [allMatching, setAllMatching] = useState<boolean>(false);
	const [loadingAll, setLoadingAll] = useState<boolean>(false);
	const lastClicked = useRef<Offer['uid'] | null>(null);
	const paramsKey = toParams(filters).toString();
	const clearSelection = useCallback(() => {
		setSelected(new Set());
		setAllMatching(false);
	}, []);
	// another filter -> the selection goes (state adjusted during render, not in an effect)
	const [selectionKey, setSelectionKey] = useState<string>(paramsKey);
	if (paramsKey !== selectionKey) {
		setSelectionKey(paramsKey);
		clearSelection();
	}
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && !document.querySelector('[role="dialog"],[role="alertdialog"]')) clearSelection();
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	}, [clearSelection]);

	const offersRef = useRef<Offer[]>(offers);
	useEffect(() => {
		offersRef.current = offers;
	}, [offers]);
	const onPick = useCallback<OfferPickHandler>((uid, on, shift) => {
		const uids = offersRef.current.map(o => o.uid);
		const last = lastClicked.current; // read before setState – the updater runs later
		const range =
			shift && last && uids.includes(last)
				? uids.slice(
						Math.min(uids.indexOf(last), uids.indexOf(uid)),
						Math.max(uids.indexOf(last), uids.indexOf(uid)) + 1,
					)
				: [uid];
		lastClicked.current = uid;
		setAllMatching(false);
		setSelected(prev => {
			const next = new Set(prev);
			range.forEach(u => (on ? next.add(u) : next.delete(u)));
			return next;
		});
	}, []);

	const selectAllMatching = async () => {
		setLoadingAll(true);
		try {
			const r = await fetchMatchingUids(filters);
			setSelected(new Set(r.uids));
			setAllMatching(true);
		} catch (e) {
			toast.error(t('Could not load the offer list: {message}', { message: (e as Error).message }));
		} finally {
			setLoadingAll(false);
		}
	};

	return {
		selected,
		setSelected,
		allMatching,
		setAllMatching,
		loadingAll,
		clearSelection,
		onPick,
		selectAllMatching,
	};
}
