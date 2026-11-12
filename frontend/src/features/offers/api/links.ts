// Linki do pobrania (zwykłe <a href>, nie zapytania XHR).
import { toParams } from "@/features/offers/filters/model";
import type { Filters } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

/** GET /api/export.xlsx – przefiltrowana lista (wszystkie strony) jako Excel. */
export const exportXlsxUrl = (filters: Filters) => http.getUri({ url: "/export.xlsx", params: toParams(filters) });
