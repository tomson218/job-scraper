import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Inbox, ListChecks, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { useConfirm } from '@/shared/components/Confirm';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import { useOffers } from '@/features/offers/api/queries/useOffers';
import { toParams } from '@/features/offers/filters/model';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import type { BulkAction, OfferAction } from '@/features/offers/types/actions';
import type { CvMatch } from '@/features/offers/types/fit';
import type { FollowupAction, OffersPage } from '@/features/offers/types/requests';
import type {
	CvNames,
	LabelNames,
	OfferPickHandler,
	OfferSelection,
	PagingUpdate,
	SourceNames,
} from '@/features/offers/types/ui';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferStatus } from '@/features/offers/types/status';
import { BulkBar } from '@/features/offers/components/BulkBar';
import { BulkNoteDialog } from '@/features/offers/components/BulkNoteDialog';
import { useOpenSelected } from '@/features/offers/hooks/useOpenSelected';
import { NoteDialog } from '@/features/offers/components/NoteDialog';
import { OfferTextDialog } from '@/features/offers/components/OfferTextDialog';
import { useKeepOfferText } from '@/features/offers/hooks/useKeepOfferText';
import { CompanyLinkDialog } from '@/features/offers/components/CompanyLinkDialog';
import { useFollowup } from '@/features/offers/api/mutations/useFollowup';
import { useOfferShortcuts } from '@/features/offers/hooks/useOfferShortcuts';
import { OfferItem } from '@/features/offers/components/OfferItem';
import { OffersPagination } from '@/features/offers/components/OffersPagination';
import { countOf } from '@/shared/common/countOf';

const DONE_MSG: Partial<Record<OfferStatus, string>> = {
	rejected: 'Offer rejected',
	hidden: 'Offer hidden',
	applied: 'Marked as applied',
	interesting: 'Marked as interesting',
	new: 'Restored',
	interview: 'Interview – good luck!',
};
const FOLLOWUP_MSG: Record<FollowupAction, string> = {
	reminded: 'Reminder saved – the counter restarts',
	declined: 'Moved to rejected',
	interview: 'Moved to "Interview"',
};

const isFollowupAction = (act: OfferAction): act is `followup:${FollowupAction}` => act.startsWith('followup:');
const isStarAction = (act: OfferAction) => act === 'star';
/** From this many offers, moving them to rejected / hidden needs a confirmation. */
const CONFIRM_ABOVE = 20;

interface Props {
	filters: Filters;
	paging: Paging;
	setPaging: PagingUpdate;
}

/** The PATCH body of a bulk star / unstar / move action. */
function bulkBody(a: Extract<BulkAction, { type: 'star' | 'unstar' | 'move' }>) {
	if (a.type === 'star') return { starred: 1 };
	if (a.type === 'unstar') return { starred: 0 };
	return { status: a.status };
}

/** State of the "select all on this page" checkbox. */
function checkboxState(isAllSelected: boolean, selectedCount: number): boolean | 'indeterminate' {
	if (isAllSelected) return true;
	if (selectedCount > 0) return 'indeterminate';
	return false;
}

/** A page of offers + selection (also "all matching" – from all pages) and bulk actions. */
export function OfferList({ filters, paging, setPaging }: Props) {
	const confirm = useConfirm();
	const { data: meta } = useMeta();
	const q = useOffers(filters, paging);
	const patch = usePatchOffer(filters, paging);
	const followup = useFollowup();
	const bulk = useBulkUpdate();
	const alive = useStartAlive();
	const keepText = useKeepOfferText();
	const fetchMatchingUids = useFetchMatchingUids();
	const openSelected = useOpenSelected();

	const offers = useMemo<Offer[]>(() => q.data?.offers ?? [], [q.data]);
	const total: OffersPage['total'] = q.data?.total ?? 0;
	const pages: Paging['page'] = Math.max(1, Math.ceil(total / paging.size));

	// page out of range (e.g. after moving the offers from the last page) -> the last existing one
	useEffect(() => {
		if (q.isSuccess && !q.isPlaceholderData && paging.page > pages) setPaging({ page: pages });
	}, [q.isSuccess, q.isPlaceholderData, paging.page, pages, setPaging]);

	// ------------------------------------------------ selection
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
			for (const u of range) on ? next.add(u) : next.delete(u);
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
			toast.error('Could not load the offer list: ' + (e as Error).message);
		} finally {
			setLoadingAll(false);
		}
	};

	// ------------------------------------------------ single offer actions
	const [noteFor, setNoteFor] = useState<Offer | null>(null);
	const [linkFor, setLinkFor] = useState<Offer | null>(null);
	const [textFor, setTextFor] = useState<Offer | null>(null);
	/** the selected offers the bulk note dialog is open for (empty = closed) */
	const [noteForMany, setNoteForMany] = useState<Offer['uid'][]>([]);
	const patchMutate = patch.mutate;
	const followupMutate = followup.mutate;
	const onAction = useCallback(
		(o: Offer, act: OfferAction) => {
			if (act === 'note') return setNoteFor(o);
			if (act === 'company_link') return setLinkFor(o);
			if (act === 'text') return setTextFor(o);
			if (isFollowupAction(act)) {
				const action = act.slice('followup:'.length) as FollowupAction;
				return followupMutate(
					{ uid: o.uid, action },
					{
						onSuccess: () => toast.success(FOLLOWUP_MSG[action]),
						onError: e => toast.error('Not saved: ' + e.message),
					},
				);
			}
			const body = isStarAction(act)
				? { starred: o.starred ? 0 : 1 }
				: { status: (o.status === act ? 'new' : act) as OfferStatus };
			patchMutate(
				{ uid: o.uid, patch: body },
				{
					onSuccess: () => {
						if (body.status) toast.success(DONE_MSG[body.status] ?? 'Saved');
						keepText([o.uid], body.status);
					},
					onError: e => toast.error('Not saved: ' + e.message),
				},
			);
		},
		[patchMutate, followupMutate, keepText],
	);

	const isSelected = useCallback((uid: Offer['uid']) => selected.has(uid), [selected]);
	const activeUid = useOfferShortcuts(offers, { onAction, onPick, isSelected });

	const onApply = useCallback(
		(o: Offer, cv: CvMatch) => {
			window.open(o.url, '_blank', 'noopener,noreferrer');
			patchMutate(
				{ uid: o.uid, patch: { status: 'applied', applied_cv: cv.profile } },
				{
					onSuccess: () => {
						toast.success(`Applied with CV "${cv.profile_name}"`, {
							description: cv.has_file
								? 'Download the CV file from the "Apply" list.'
								: 'This profile has no file – add it in "My CVs".',
						});
						keepText([o.uid], 'applied');
					},
					onError: e => toast.error('Not saved: ' + e.message),
				},
			);
		},
		[patchMutate, keepText],
	);

	// ------------------------------------------------ bulk actions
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

	// ------------------------------------------------ render
	const names = useMemo<SourceNames>(
		() => Object.fromEntries((meta?.sources ?? []).map(s => [s.key, s.name])),
		[meta],
	);
	const voiNames = useMemo<LabelNames>(() => Object.fromEntries(meta?.voivodeships ?? []), [meta]);
	const contractNames = useMemo<LabelNames>(() => Object.fromEntries(meta?.contracts ?? []), [meta]);
	const cvNames = useMemo<CvNames>(
		() => Object.fromEntries((meta?.cv_profiles ?? []).map(p => [p.id, p.name])),
		[meta],
	);
	const lastSeen = meta?.last_seen_at ?? '';
	const homeName = meta?.home ?? 'Jędrzejów';
	const n = selected.size;
	const loadedSelected = offers.filter(o => selected.has(o.uid)).length;
	const allLoadedSelected = offers.length > 0 && loadedSelected === offers.length;
	const pageChecked = checkboxState(allLoadedSelected, loadedSelected);

	return (
		<>
			<section aria-labelledby='offers-heading' aria-busy={q.isFetching}>
				<header className='flex flex-wrap items-center justify-between gap-2 px-0.5 py-2.5 text-sm'>
					<h2 id='offers-heading' className='sr-only'>
						Offers
					</h2>
					<label className='flex items-center gap-2'>
						<Checkbox
							aria-label='Select all on this page'
							checked={pageChecked}
							onCheckedChange={v => {
								setAllMatching(false);
								setSelected(v === true ? new Set(offers.map(o => o.uid)) : new Set());
							}}
						/>
						<output className='text-muted-foreground'>
							{total
								? countOf(total, 'offer') +
									(pages > 1 ? ` · page ${Math.min(paging.page, pages)} of ${pages}` : '')
								: ''}
						</output>
						{q.isFetching && (
							<Loader2 className='size-3.5 animate-spin text-muted-foreground' aria-label='refreshing' />
						)}
					</label>
					{total > 0 && !allMatching && (
						<Button
							variant='link'
							size='sm'
							className='h-auto px-1'
							disabled={loadingAll}
							onClick={selectAllMatching}>
							{loadingAll ? <Loader2 className='animate-spin' /> : <ListChecks />} Select all matching the
							filters ({total})
						</Button>
					)}
				</header>

				{q.isError && <Empty title='Error'>Could not load offers: {q.error.message}</Empty>}

				<ol className='grid gap-2'>
					{offers.map(o => (
						<OfferItem
							key={o.uid}
							offer={o}
							selected={selected.has(o.uid)}
							active={o.uid === activeUid}
							isNew={o.status === 'new' && (!lastSeen || o.first_seen > lastSeen)}
							showProfileName={filters.cv === 'best'}
							sourceNames={names}
							voiNames={voiNames}
							contractNames={contractNames}
							cvNames={cvNames}
							homeName={homeName}
							onPick={onPick}
							onAction={onAction}
							onApply={onApply}
						/>
					))}
				</ol>

				{q.isSuccess && !total && (
					<Empty title='Empty'>
						{meta?.stats.total ? (
							'Nothing matches the filters. Try clearing them or switch to another tab.'
						) : (
							<>
								Click <b>Fetch new offers</b> to collect offers from all job boards.
							</>
						)}
					</Empty>
				)}

				{total > 0 && (
					<OffersPagination
						filters={filters}
						paging={paging}
						total={total}
						onSizeChange={size => setPaging({ size })}
					/>
				)}
			</section>

			{n > 0 && <BulkBar count={n} allMatching={allMatching} busy={bulk.isPending} onAction={onBulk} />}
			<NoteDialog offer={noteFor} filters={filters} paging={paging} onClose={() => setNoteFor(null)} />
			<OfferTextDialog offer={textFor} onClose={() => setTextFor(null)} />
			<BulkNoteDialog uids={noteForMany} onClose={() => setNoteForMany([])} onDone={clearSelection} />
			<CompanyLinkDialog offer={linkFor} filters={filters} paging={paging} onClose={() => setLinkFor(null)} />
		</>
	);
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className='flex flex-col items-center gap-1.5 px-3 py-16 text-center text-muted-foreground'>
			<Inbox className='mb-2 size-8' aria-hidden='true' />
			<h2 className='text-lg font-semibold text-foreground'>{title}</h2>
			<p>{children}</p>
		</section>
	);
}
