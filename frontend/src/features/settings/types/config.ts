// App settings (GET/PUT /api/config) – stored in data/config.json.
import type { CvDetails } from '@/features/cv/types/cvDetails';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { Requirements } from '@/features/requirements/types/requirements';
import type { NotifyConfig } from '@/features/settings/types/notify';
import type { GoogleSettings } from '@/features/google/types/googleSettings';
import type { Language } from '@/shared/translations/language';
import type { SavedView } from '@/features/offers/types/savedView';

export interface SourceConfig {
	enabled: boolean;
	/** read-only – a job board's name cannot be changed through the API */
	name?: string;
	/** only job boards scraped "from a link list" (solid.jobs, inhire.io) */
	list_urls?: string[];
	link_pattern?: string;
}

export interface AliveCheckConfig {
	after_scrape?: boolean;
	/** how many hours between re-checks of an offer (min. 1) */
	hours?: number;
}

/** Rule conditions – locations (remote / voi / my_voi) are OR-ed, the rest AND-ed. */
export interface RuleWhen {
	remote?: boolean;
	voi?: string[];
	my_voi?: boolean;
	/** null = no condition; when the offer gives no years it matches unless it is senior */
	max_years?: number | null;
	contract_only?: string[];
	contract_any?: string[];
	levels?: string[];
	title_any?: string[];
	company_any?: string[];
	sources?: string[];
	min_salary?: number;
	/** job categories ("backend") or subcategories ("backend.python") – any one is enough */
	categories?: string[];
	/** driving distance from home at most this many km (a location condition – OR-ed with the others); null = no condition */
	max_km?: number | null;
	/** required English: a / b / c, none = not stated (any one is enough) */
	english?: string[];
	/** working time: full / part / temp, none = not stated (any one is enough) */
	employment?: string[];
	/** only remote offers possible from abroad only (e.g. "Remote, Lisbon") */
	abroad_remote?: boolean;
}

export type RuleAction = { status: 'interesting' | 'rejected' | 'hidden' } | { starred: 1 };

export interface Rule {
	id: string;
	name: string;
	enabled: boolean;
	when: RuleWhen;
	action: RuleAction;
}

export interface Blacklist {
	titles: string[];
	companies: string[];
	phrases: string[];
}

export interface Home {
	name: string;
	lat?: number | null;
	lon?: number | null;
}

export interface Config {
	keywords: string[];
	/** roles picked in Settings → Search (category / subcategory keys), searched in English and Polish */
	search_roles: string[];
	/** skills picked in Settings → Search (names from meta.skill_names) */
	search_skills: string[];
	exclude_keywords: Config['keywords'];
	location: string;
	max_pages: number;
	headless: boolean;
	sources: Record<string, SourceConfig>;
	cv_profiles: CvProfile[];
	/** personal details for CVs tailored to an offer */
	cv_details: CvDetails;
	my_voivodeships: string[];
	alive_check?: AliveCheckConfig;
	rules: Rule[];
	blacklist: Blacklist;
	/** apply the rules automatically after every scrape */
	rules_auto: boolean;
	followup_days: number;
	/** applications a day to aim for (Statistics → Pace), 1–200, default 10 */
	daily_goal?: number;
	/** saved filter views of the offer list */
	saved_views: SavedView[];
	/** travel origin: a name (geocoded) or coordinates */
	home: Home;
	travel?: { after_scrape?: boolean };
	/** my job requirements (the /requirements view) – also written to data/requirements.md for AI agents */
	requirements: Requirements;
	/** email notifications after a fetch (the password is never returned) */
	notify: NotifyConfig;
	/** what the Google integration may do (Gmail and Google Calendar) */
	google: GoogleSettings;
	/** the panel language chosen for this account (unset: the one kept in the browser) */
	ui_language?: Language;
}

/** PUT /api/config body – everything optional, job boards partial. */
export type ConfigUpdate = Partial<Omit<Config, 'sources'>> & {
	sources?: Record<string, Partial<SourceConfig>>;
};
