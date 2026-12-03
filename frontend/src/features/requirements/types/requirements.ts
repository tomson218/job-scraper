// My job requirements (config.json → "requirements"); also served as Markdown for AI agents (GET /api/requirements.md).
import type { WorkMode } from '@/features/offers/types/offer';

/** A work mode the user can accept (WorkMode without the "unknown" value). */
export type AcceptedWorkMode = Exclude<WorkMode, ''>;

export interface Requirements {
	/** PLN gross per month; null = not set */
	min_salary_uop: number | null;
	/** PLN net per month (invoice); null = not set */
	min_salary_b2b: Requirements['min_salary_uop'];
	desired_salary: Requirements['min_salary_uop'];
	/** accepted contract keys (uop, b2b, zlecenie, dzielo, staz); empty = any */
	contracts: string[];
	/** empty = any */
	work_modes: AcceptedWorkMode[];
	/** driving distance / time from home (Ustawienia → Dojazd); null = no limit */
	max_km: number | null;
	max_minutes: Requirements['max_km'];
	avoid_skills: string[];
	want_skills: Requirements['avoid_skills'];
	benefits: Requirements['avoid_skills'];
	/** availability / notice period */
	start: string;
	languages: Requirements['start'];
	/** free text for AI agents */
	notes: Requirements['start'];
}
