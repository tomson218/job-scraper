// Download links (plain <a href>, not XHR requests).
import { toParams } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import { http } from '@/shared/lib/http/client';

/** GET /api/export.xlsx – the filtered list (all pages) as Excel. */
export const exportXlsxUrl = (filters: Filters) => http.getUri({ url: '/export.xlsx', params: toParams(filters) });

/** GET /api/export.csv – the same list and columns as CSV (UTF-8, comma-separated). */
export const exportCsvUrl = (filters: Filters) => http.getUri({ url: '/export.csv', params: toParams(filters) });

/** GET /api/offers/<uid>/interview.ics – the interview as a calendar file. */
export const interviewFileUrl = (uid: Offer['uid']) =>
	http.getUri({ url: `/offers/${encodeURIComponent(uid)}/interview.ics` });
