import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

/** 80.2 km, 62 min -> "80 km · 1 h 2 min" */
export function formatTravel(o: Offer): string {
	const minutes = Math.round(o.travel_min ?? 0);
	const hours = Math.floor(minutes / 60);
	const time = hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
	return `${Math.round(o.travel_km ?? 0)} km · ${time}`;
}

export const yearsText = (o: Offer): string =>
	t('requires {count} year of experience|requires {count} years of experience', { count: o.req_years ?? 0 });
