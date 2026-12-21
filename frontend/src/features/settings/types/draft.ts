// Local copy of the settings edited on the Settings page (conversions: settings/model/draft.ts).
// CV profiles are edited by a separate view (/cv), so they are not here.
import type { AliveCheckConfig, Config, Rule } from '@/features/settings/types/config';
import type { NotifyConfig } from '@/features/settings/types/notify';
import type { GoogleSettings } from '@/features/google/types/googleSettings';

export interface Draft {
	/** phrases as textarea text (one per line) */
	keywords: string;
	searchRoles: Config['search_roles'];
	searchSkills: Config['search_skills'];
	exclude: string;
	pages: Config['max_pages'];
	location: Config['location'];
	/** "show the browser window" = the inverse of headless */
	visible: Config['headless'];
	myVoi: Config['my_voivodeships'];
	aliveAfter: NonNullable<AliveCheckConfig['after_scrape']>;
	aliveHours: NonNullable<AliveCheckConfig['hours']>;
	sources: Config['sources'];
	rules: Rule[];
	rulesAuto: Config['rules_auto'];
	/** blacklists as text (one entry per line) */
	blTitles: string;
	blCompanies: string;
	blPhrases: string;
	followupDays: Config['followup_days'];
	homeName: Config['home']['name'];
	/** home coordinates as form field text ('' = look up by name) */
	homeLat: string;
	homeLon: string;
	travelAfter: boolean;
	/** email notifications – password: '' = keep the stored one */
	notify: NotifyConfig;
	google: GoogleSettings;
}
