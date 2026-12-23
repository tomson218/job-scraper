// Offer list view state types (selection, name dictionaries, filter / page updates).
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { LabeledKey, SourceInfo } from '@/features/meta/types/meta';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';

/** Selected offers – also from other pages ("select all matching"). */
export type OfferSelection = Set<Offer['uid']>;

/** A click on an offer's checkbox; `shift` = select the range from the last clicked one. */
export type OfferPickHandler = (uid: Offer['uid'], checked: boolean, shift: boolean) => void;

/** Job board key -> display name. */
export type SourceNames = Record<SourceInfo['key'], SourceInfo['name']>;
/** Key (voivodeship, contract type) -> label. */
export type LabelNames = Record<LabeledKey[0], LabeledKey[1]>;
/** CV profile id -> profile name. */
export type CvNames = Record<CvProfile['id'], CvProfile['name']>;

/** A filter change (the tab is in the URL path, so no `status`). */
/** The search part of the address listing the offers of one job category (key), e.g. "categories=backend.python". */
export type CategoryLink = (key: string) => string;

export type FiltersUpdate = (patch: Partial<Omit<Filters, 'status'>>) => void;
/** A page / page size change. */
export type PagingUpdate = (patch: Partial<Paging>) => void;
