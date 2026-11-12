// Publiczne API feature'a „oferty” – inne części aplikacji importują stąd.
export { invalidateOfferData, offerKeys } from "@/features/offers/api/keys";
export { exportXlsxUrl } from "@/features/offers/api/links";
export { fetchOffers, offersQueryOptions, useOffers } from "@/features/offers/api/queries/useOffers";
export { freshCountQueryOptions, useFreshCount } from "@/features/offers/api/queries/useFreshCount";
export { fetchMatchingUids, matchingUidsQueryOptions, useFetchMatchingUids } from "@/features/offers/api/queries/useMatchingUids";
export { patchOffer, usePatchOffer } from "@/features/offers/api/mutations/usePatchOffer";
export { bulkUpdate, useBulkUpdate } from "@/features/offers/api/mutations/useBulkUpdate";
export { markSeen, useMarkSeen } from "@/features/offers/api/mutations/useMarkSeen";
export { DEFAULT_FILTERS, fitsTab, toParams } from "@/features/offers/filters/model";
export { filtersFromSearch, offersPath, pagingFromSearch, searchFromFilters } from "@/features/offers/filters/url";
export { useFilters } from "@/features/offers/filters/useFilters";
export { OffersPage } from "@/features/offers/pages/OffersPage";
export type * from "@/features/offers/types";
