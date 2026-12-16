// GET /api/cv/roles – job titles offered as checkboxes in the CV profiles and the limits the backend applies.
import type { CvProfile } from '@/features/cv/types/cvProfile';

export interface CvRoleOptions {
	/** first variant of every search phrase, then the titles already in the profiles */
	roles: CvProfile['roles'];
	/** titles kept per profile */
	max_roles: number;
	/** characters kept per title */
	max_length: number;
}
