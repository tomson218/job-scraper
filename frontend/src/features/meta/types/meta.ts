// Panel metadata (GET /api/meta): filter dictionaries, CV profiles, stats, scrape history.
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { Run, Stats } from '@/features/meta/types/stats';
import type { SourceConfig } from '@/features/settings/types/config';

export interface SourceInfo extends Pick<SourceConfig, 'enabled'> {
	key: string;
	name: NonNullable<SourceConfig['name']>;
}

/** [key, label] pairs – the list keeps the backend order. */
export type LabeledKey = [key: string, label: string];

/** Short CV profile (for filters and badges) – `file` is always present (null = no file). */
export type CvProfileSummary = Required<Pick<CvProfile, 'id' | 'name' | 'file'>>;

/** A job subcategory (e.g. "backend.python") with the number of active offers. */
export interface SubcategoryCount {
	key: string;
	name: string;
	/** English and Polish job titles a role picked in Settings → Search searches for */
	titles: string[];
	count: number;
}

/** A main job category (e.g. "backend") with its subcategories; "other" comes last and has none. */
export interface CategoryCount extends SubcategoryCount {
	subcategories: SubcategoryCount[];
}

/** Last rules application (for "Cofnij"). */
export interface RulesBatch {
	batch: number;
	ts: string;
	count: number;
}

export interface Meta {
	sources: SourceInfo[];
	keywords: string[];
	/** the skills of the CV profiles (no repeats) – quick picks of the skills filter */
	skill_options: string[];
	/** every skill of the dictionary – what Settings → Search can pick */
	skill_names: string[];
	voivodeships: LabeledKey[];
	my_voivodeships: string[];
	contracts: LabeledKey[];
	/** [key, label]: full / part / temp */
	employment_types: LabeledKey[];
	cv_profiles: CvProfileSummary[];
	stats: Stats;
	last_seen_at: string;
	runs: Run[];
	/** built-in job categories with subcategories (the category picker) */
	categories: CategoryCount[];
	followup_days: number;
	last_rules: RulesBatch | null;
	/** where the driving distance is computed from (Settings → Commute), e.g. "Jędrzejów" */
	home: string;
}
