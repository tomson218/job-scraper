import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useOffers } from '@/features/offers/api/queries/useOffers';
import type { CategoryLink, CvNames, LabelNames, PagingUpdate, SourceNames } from '@/features/offers/types/ui';
import { categoryNames } from '@/shared/common/categories';
import { searchFromFilters } from '@/features/offers/filters/url';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import { BulkBar } from '@/features/offers/components/BulkBar';
import { BulkNoteDialog } from '@/features/offers/components/BulkNoteDialog';
import { NoteDialog } from '@/features/offers/components/NoteDialog';
import { OfferTextDialog } from '@/features/offers/components/OfferTextDialog';
import { InterviewDialog } from '@/features/offers/components/InterviewDialog';
import { OfferHistoryDialog } from '@/features/offers/components/OfferHistoryDialog';
import { CompanyLinkDialog } from '@/features/offers/components/CompanyLinkDialog';
import { EditOfferDialog } from '@/features/offers/components/EditOfferDialog';
import { useOfferShortcuts } from '@/features/offers/hooks/useOfferShortcuts';
import { OfferItem } from '@/features/offers/components/OfferItem';
import { OffersPagination } from '@/features/offers/components/OffersPagination';
import { OfferListHeader } from '@/features/offers/components/OfferListHeader';
import type { OffersPage } from '@/features/offers/types/requests';
import { useOfferSelection } from '@/features/offers/hooks/useOfferSelection';
import { useOfferActions } from '@/features/offers/hooks/useOfferActions';
import { useBulkActions } from '@/features/offers/hooks/useBulkActions';
import { EmptyState } from '@/features/offers/components/EmptyState';
import { useSections } from '@/features/sections/api/queries/useSections';
import { NewSectionDialog } from '@/features/sections/components/NewSectionDialog';
import { sectionNames } from '@/features/sections/lib/sectionName';
import type { SectionNames } from '@/features/sections/types/sectionNames';
import { t } from '@/shared/translations/translate';

interface Props {
	filters: Filters;
	paging: Paging;
	setPaging: PagingUpdate;
}

/** A page of offers + selection (also "all matching" – from all pages) and bulk actions. */
export function OfferList({ filters, paging, setPaging }: Props) {
	const { data: meta } = useMeta();
	const { data: sections = [] } = useSections();
	const offersQuery = useOffers(filters, paging);

	const offers = useMemo<Offer[]>(() => offersQuery.data?.offers ?? [], [offersQuery.data]);
	const total: OffersPage['total'] = offersQuery.data?.total ?? 0;
	const pages: Paging['page'] = Math.max(1, Math.ceil(total / paging.size));

	// page out of range (e.g. after moving the offers from the last page) -> the last existing one
	useEffect(() => {
		if (offersQuery.isSuccess && !offersQuery.isPlaceholderData && paging.page > pages) setPaging({ page: pages });
	}, [offersQuery.isSuccess, offersQuery.isPlaceholderData, paging.page, pages, setPaging]);

	const {
		selected,
		setSelected,
		allMatching,
		setAllMatching,
		loadingAll,
		clearSelection,
		onPick,
		selectAllMatching,
	} = useOfferSelection(filters, offers);

	const [noteFor, setNoteFor] = useState<Offer | null>(null);
	const [linkFor, setLinkFor] = useState<Offer | null>(null);
	const [editFor, setEditFor] = useState<Offer | null>(null);
	const [textFor, setTextFor] = useState<Offer | null>(null);
	const [historyFor, setHistoryFor] = useState<Offer | null>(null);
	const [interviewFor, setInterviewFor] = useState<Offer | null>(null);
	/** the selected offers the bulk note dialog is open for (empty = closed) */
	const [noteForMany, setNoteForMany] = useState<Offer['uid'][]>([]);
	/** the selected offers the "new section" dialog is open for (empty = closed) */
	const [newSectionFor, setNewSectionFor] = useState<Offer['uid'][]>([]);
	const { onAction, onApply } = useOfferActions(filters, paging, {
		setNoteFor,
		setLinkFor,
		setTextFor,
		setHistoryFor,
		setInterviewFor,
		setEditFor,
	});
	const isSelected = useCallback((uid: Offer['uid']) => selected.has(uid), [selected]);
	const activeUid = useOfferShortcuts(offers, { onAction, onPick, isSelected });
	const { onBulk, busy } = useBulkActions({
		offers,
		selected,
		allMatching,
		clearSelection,
		setNoteForMany,
		setNewSectionFor,
	});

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
	const sectionNamesById = useMemo<SectionNames>(() => sectionNames(sections), [sections]);
	const categoryNamesByKey = useMemo<LabelNames>(() => categoryNames(meta?.categories ?? []), [meta]);
	const categoryLink = useCallback<CategoryLink>(
		key => searchFromFilters({ ...filters, categories: [key] }, { ...paging, page: 1 }).toString(),
		[filters, paging],
	);
	const currentSection = sections.find(s => s.id === filters.section) ?? null;
	const lastSeen = meta?.last_seen_at ?? '';
	const homeName = meta?.home ?? 'Jędrzejów';
	const selectedCount = selected.size;
	const isEmptyResult = offersQuery.isSuccess && !total;
	const isNewOffer = (offer: Offer) => offer.status === 'new' && (!lastSeen || offer.first_seen > lastSeen);

	return (
		<>
			<section aria-labelledby='offers-heading' aria-busy={offersQuery.isFetching}>
				<OfferListHeader
					offers={offers}
					total={total}
					page={paging.page}
					pages={pages}
					isFetching={offersQuery.isFetching}
					selected={selected}
					setSelected={setSelected}
					allMatching={allMatching}
					setAllMatching={setAllMatching}
					loadingAll={loadingAll}
					selectAllMatching={selectAllMatching}
				/>

				{offersQuery.isError && (
					<EmptyState title={t('Error')}>
						{t('Could not load offers: {message}', { message: offersQuery.error.message })}
					</EmptyState>
				)}

				<ol className='stack-sm'>
					{offers.map(o => (
						<OfferItem
							key={o.uid}
							offer={o}
							selected={selected.has(o.uid)}
							active={o.uid === activeUid}
							isNew={isNewOffer(o)}
							showProfileName={filters.cv === 'best'}
							sourceNames={names}
							voiNames={voiNames}
							contractNames={contractNames}
							cvNames={cvNames}
							sectionNames={sectionNamesById}
							categoryNames={categoryNamesByKey}
							categoryLink={categoryLink}
							homeName={homeName}
							onPick={onPick}
							onAction={onAction}
							onApply={onApply}
						/>
					))}
				</ol>

				{isEmptyResult && (
					<EmptyState title={t('Empty')}>
						{meta?.stats.total ? (
							t('Nothing matches the filters. Try clearing them or switch to another tab.')
						) : (
							<>
								{t('Click')} <b>{t('Fetch new offers')}</b>{' '}
								{t('to collect offers from all job boards.')}
							</>
						)}
					</EmptyState>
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

			{selectedCount > 0 && (
				<BulkBar
					count={selectedCount}
					allMatching={allMatching}
					busy={busy}
					sections={sections}
					currentSection={currentSection}
					onAction={onBulk}
				/>
			)}
			<NoteDialog offer={noteFor} filters={filters} paging={paging} onClose={() => setNoteFor(null)} />
			<OfferTextDialog offer={textFor} onClose={() => setTextFor(null)} />
			<OfferHistoryDialog offer={historyFor} cvNames={cvNames} onClose={() => setHistoryFor(null)} />
			<InterviewDialog
				offer={interviewFor}
				filters={filters}
				paging={paging}
				onClose={() => setInterviewFor(null)}
			/>
			<BulkNoteDialog uids={noteForMany} onClose={() => setNoteForMany([])} onDone={clearSelection} />
			<NewSectionDialog uids={newSectionFor} onClose={() => setNewSectionFor([])} onDone={clearSelection} />
			<CompanyLinkDialog offer={linkFor} filters={filters} paging={paging} onClose={() => setLinkFor(null)} />
			<EditOfferDialog offer={editFor} onClose={() => setEditFor(null)} />
		</>
	);
}
