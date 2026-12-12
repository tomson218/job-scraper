// A CV tailored to one offer (GET / POST /api/cv/tailor/<uid>).
import type { CvDetailsField, CvLanguage } from '@/features/cv/types/cvDetails';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { Offer } from '@/features/offers/types/offer';

export interface TailoredCvPreview {
	profile: CvProfile['id'];
	profile_name: CvProfile['name'];
	/** the offer's position without the gender marker – the CV headline */
	headline: Offer['title'];
	/** the offer's skills you have */
	matched: CvProfile['skills'];
	/** the offer's skills your profile lacks – the panel asks "I have this skill" */
	missing: CvProfile['skills'];
	/** the profile's skills the offer does not mention */
	other: CvProfile['skills'];
	language: CvLanguage;
	/** required personal details still empty – no file until they are filled in */
	missing_details: CvDetailsField[];
}

export interface TailoredCvRequest {
	profile: CvProfile['id'];
	/** missing skills ticked "I have this skill" */
	skills: CvProfile['skills'];
	/** also add the ticked skills to the profile */
	save_skills: boolean;
}

/** The downloaded file. */
export interface TailoredCvFile {
	blob: Blob;
	fileName: string;
}
