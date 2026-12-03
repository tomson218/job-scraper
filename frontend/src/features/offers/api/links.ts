// Download links (plain <a href>, not XHR requests).
import { toParams } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import { http } from '@/shared/lib/http/client';

/** GET /api/export.xlsx – the filtered list (all pages) as Excel. */
export const exportXlsxUrl = (filters: Filters) => http.getUri({ url: '/export.xlsx', params: toParams(filters) });
