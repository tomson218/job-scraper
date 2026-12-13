// Personal details for generated CVs (setting `cv_details`, one per account).

/** Language of the CV headings. */
export type CvLanguage = 'en' | 'pl';

export interface CvDetails {
	full_name: string;
	email: string;
	phone: string;
	location: string;
	/** one link per line (LinkedIn, GitHub, portfolio) */
	links: string;
	/** your own summary; empty = a sentence from the profile's years */
	summary: string;
	/** blocks separated by an empty line; first line = heading, lines starting with "-" = bullet points */
	experience: string;
	education: CvDetails['experience'];
	/** one language per line */
	languages: string;
	/** consent clause at the bottom of the CV */
	clause: string;
	language: CvLanguage;
}

/** Fields the backend needs before it makes a CV file. */
export type CvDetailsField = keyof Pick<CvDetails, 'full_name' | 'email' | 'experience'>;
