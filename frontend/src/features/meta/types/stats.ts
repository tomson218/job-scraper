// Database stats and scrape history (part of GET /api/meta).
import type { OfferStatus } from '@/features/offers/types/status';

/** Result of one job board in one scrape. */
export interface SourceStat {
	found?: number;
	new?: number;
	error?: string;
}

/** One finished scrape. */
export interface Run {
	finished: string;
	stats: Record<string, SourceStat>;
}

export interface Stats {
	by_status: Partial<Record<OfferStatus, number>>;
	by_source: Record<string, number>;
	by_voivodeship: Record<string, number>;
	starred: number;
	total: number;
	dead: number;
	variants: number;
	/** active remote offers from Poland (the "Zdalne" tab) */
	remote: number;
	/** "Aplikowałem" offers waiting for a follow-up */
	followup: number;
}
