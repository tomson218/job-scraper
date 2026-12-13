// Offer fit to the CV profiles (computed by the backend).
import type { CvProfile } from '@/features/cv/types/cvProfile';

/** Fit score of the offer for one CV profile (when the cv parameter is given). */
export interface Fit {
	/** 0–100 */
	score: number;
	profile: CvProfile['id'];
	profile_name: CvProfile['name'];
	/** technologies from the offer that are in the profile */
	matched: CvProfile['skills'];
	/** technologies from the offer missing from the profile */
	missing: CvProfile['skills'];
	level?: string | null;
	req_years?: number | null;
}

/** How well a CV profile fits the offer (list from the best – for choosing the CV when applying). */
export interface CvMatch extends Pick<Fit, 'profile' | 'profile_name' | 'score' | 'matched' | 'missing'> {
	/** whether the profile has an uploaded CV file (it can be downloaded and sent) */
	has_file: boolean;
}
