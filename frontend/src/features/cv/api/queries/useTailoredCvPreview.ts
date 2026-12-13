// GET /api/cv/tailor/<uid>?profile=<id> – what a CV tailored to the offer would contain (loaded when the dialog opens).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { cvKeys } from '@/features/cv/api/keys';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { TailoredCvPreview } from '@/features/cv/types/tailoredCv';
import type { Offer } from '@/features/offers/types/offer';
import { http } from '@/shared/lib/http/client';

export async function fetchTailoredCvPreview(
	uid: Offer['uid'],
	profile: CvProfile['id'],
	signal?: AbortSignal,
): Promise<TailoredCvPreview> {
	const response = await http.get<TailoredCvPreview>(`/cv/tailor/${encodeURIComponent(uid)}`, {
		params: { profile },
		signal,
	});
	return response.data;
}

export const tailoredCvPreviewQueryOptions = (uid: Offer['uid'], profile: CvProfile['id']) =>
	queryOptions({
		queryKey: cvKeys.tailor(uid, profile),
		queryFn: ({ signal }) => fetchTailoredCvPreview(uid, profile, signal),
	});

/** uid null = the dialog is closed – nothing is loaded. */
export const useTailoredCvPreview = (uid: Offer['uid'] | null, profile: CvProfile['id']) =>
	useQuery({ ...tailoredCvPreviewQueryOptions(uid ?? '', profile), enabled: uid !== null });
