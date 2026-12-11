// Download links (plain <a download>, not XHR requests).
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { http } from '@/shared/lib/http/client';

/** GET /api/cv/<profile_id>/file – the profile's CV file. */
export const cvFileUrl = (profileId: CvProfile['id']) =>
	http.getUri({ url: `/cv/${encodeURIComponent(profileId)}/file` });
