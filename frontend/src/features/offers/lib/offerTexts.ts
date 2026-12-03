import type { Offer } from '@/features/offers/types/offer';

/** 80.2 km, 62 min -> "80 km · 1 h 2 min" */
export function formatTravel(o: Offer): string {
	const minutes = Math.round(o.travel_min ?? 0);
	const hours = Math.floor(minutes / 60);
	const time = hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
	return `${Math.round(o.travel_km ?? 0)} km · ${time}`;
}

const isSingleYear = (years: Offer['req_years']) => years === 1;

export function yearsText(o: Offer): string {
	const unit = isSingleYear(o.req_years) ? 'year' : 'years';
	return `requires ${o.req_years} ${unit} of experience`;
}
