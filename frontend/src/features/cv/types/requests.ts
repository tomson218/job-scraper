// Requests and responses of the CV file API.
import type { CvFileInfo, CvProfile } from '@/features/cv/types/cvProfile';

/** File upload arguments (POST /api/cv/<profile_id>/file, multipart). */
export interface UploadCvFileVars {
	profileId: CvProfile['id'];
	file: File;
}

/** Body POST /api/cv/extract – pasted CV text. */
export interface CvExtractRequest {
	text: string;
}

/** Response of POST /api/cv/extract. */
export type CvExtractResult = Pick<CvProfile, 'skills'>;

/** Response of DELETE /api/cv/<profile_id>/file – `deleted` = false when there was no file. */
export interface DeleteCvFileResult {
	deleted: boolean;
}

/** File size in bytes (for "KB / MB" formatting). */
export type CvFileSize = CvFileInfo['size'];
