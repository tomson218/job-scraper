// TanStack Query keys for the offer sections.
import type { QueryClient } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';

export const sectionKeys = {
	all: ['sections'] as const,
};

/** The section list (names, counts) and the offer lists (the section badges and the section filter). */
export function invalidateSectionData(qc: QueryClient) {
	return Promise.all([
		qc.invalidateQueries({ queryKey: sectionKeys.all }),
		qc.invalidateQueries({ queryKey: offerKeys.all }),
	]);
}
