// TanStack Query keys for CVs.
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { Offer } from '@/features/offers/types/offer';

export const cvKeys = {
	all: ['cv'] as const,
	/** job titles offered as checkboxes in the CV profiles */
	roles: () => [...cvKeys.all, 'roles'] as const,
	/** what a CV tailored to the offer would contain (profile '' = the best match) */
	tailor: (uid: Offer['uid'], profile: CvProfile['id']) => [...cvKeys.all, 'tailor', uid, profile] as const,
};
