// POST /api/cv/tailor/<uid> – the tailored CV as a Word file (and, on request, the ticked skills saved to the profile).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cvKeys } from '@/features/cv/api/keys';
import type { TailoredCvFile, TailoredCvRequest } from '@/features/cv/types/tailoredCv';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { Offer } from '@/features/offers/types/offer';
import { configKeys } from '@/features/settings/api/keys';
import { http } from '@/shared/lib/http/client';
import { ApiError } from '@/shared/lib/http/errors';
import type { ApiErrorBody } from '@/shared/lib/http/types';

const FALLBACK_NAME = 'CV.docx';

/** `attachment; filename="CV Jan - Alfa.docx"` -> `CV Jan - Alfa.docx` */
export function fileNameFrom(disposition: string | undefined): string {
	const match = /filename="?([^";]+)"?/.exec(disposition ?? '');
	return match?.[1] ?? FALLBACK_NAME;
}

const isBlob = (value: unknown): value is Blob => value instanceof Blob;
const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;
const responseData = (err: ApiError): unknown =>
	(err.cause as { response?: { data?: unknown } } | undefined)?.response?.data;

async function messageIn(blob: Blob): Promise<ApiErrorBody['error']> {
	try {
		return (JSON.parse(await blob.text()) as ApiErrorBody).error;
	} catch {
		return undefined;
	}
}

/** With `responseType: 'blob'` an error body also comes as a Blob – read the backend's message out of it. */
async function readableError(err: unknown): Promise<unknown> {
	if (!isApiError(err)) return err;
	const data = responseData(err);
	if (!isBlob(data)) return err;
	const message = await messageIn(data);
	return message ? new ApiError(message, err.status, err) : err;
}

export async function downloadTailoredCv(uid: Offer['uid'], body: TailoredCvRequest): Promise<TailoredCvFile> {
	try {
		const response = await http.post<Blob>(`/cv/tailor/${encodeURIComponent(uid)}`, body, {
			responseType: 'blob',
		});
		return { blob: response.data, fileName: fileNameFrom(response.headers['content-disposition']) };
	} catch (err) {
		throw await readableError(err);
	}
}

export function useDownloadTailoredCv() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: ({ uid, body }: { uid: Offer['uid']; body: TailoredCvRequest }) => downloadTailoredCv(uid, body),
		onSuccess: (_file, { body }) => {
			if (!body.save_skills) return;
			// new skills on the profile: the settings, the previews and the match scores on offers change
			return Promise.all([
				qc.invalidateQueries({ queryKey: configKeys.all }),
				qc.invalidateQueries({ queryKey: cvKeys.all }),
				invalidateOfferData(qc),
			]);
		},
	});
}
