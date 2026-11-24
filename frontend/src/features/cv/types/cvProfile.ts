// CV profiles and uploaded CV files (PDF / DOCX / TXT) – files are kept locally in data/cv/<profile id>/.
import type { Offer } from '@/features/offers/types/offer';

export interface CvFileInfo {
	name: string;
	size: number;
	/** ISO 8601 */
	uploaded: string;
}

export interface CvProfile {
	id: string;
	name: string;
	/** positions – matched against the offer title */
	roles: string[];
	skills: string[];
	years: number;
	/** candidate level – same scale as the offer level */
	level: NonNullable<Offer['level']>;
	/** read-only – the backend adds info about the uploaded file */
	file?: CvFileInfo | null;
}

/** Response after a file upload: info + skills recognised in its content. */
export interface CvUploadResult {
	file: CvFileInfo;
	skills: CvProfile['skills'];
	text_chars: number;
}
