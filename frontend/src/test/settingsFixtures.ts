// Test data for the settings – shapes match GET /api/config and the CV endpoints.
import type { Config } from '@/features/settings/types/config';
import type { CvDetails } from '@/features/cv/types/cvDetails';
import type { TailoredCvPreview } from '@/features/cv/types/tailoredCv';
import type { Requirements } from '@/features/requirements/types/requirements';

export function makeRequirements(over: Partial<Requirements> = {}): Requirements {
	return {
		min_salary_uop: null,
		min_salary_b2b: null,
		desired_salary: null,
		contracts: [],
		work_modes: [],
		max_km: null,
		max_minutes: null,
		avoid_skills: [],
		want_skills: [],
		benefits: [],
		start: '',
		languages: '',
		notes: '',
		...over,
	};
}

/** Personal details for generated CVs – empty, like a new account. */
export function makeCvDetails(over: Partial<CvDetails> = {}): CvDetails {
	return {
		full_name: '',
		email: '',
		phone: '',
		location: '',
		links: '',
		summary: '',
		experience: '',
		education: '',
		languages: '',
		clause: 'Wyrażam zgodę na przetwarzanie moich danych osobowych…',
		language: 'en',
		...over,
	};
}

/** GET /api/cv/tailor/<uid> – a profile with SQL for an offer that also asks for Python and Power BI. */
export function makeTailoredCvPreview(over: Partial<TailoredCvPreview> = {}): TailoredCvPreview {
	return {
		profile: 'cv1',
		profile_name: 'Data',
		headline: 'Data Analyst',
		matched: ['SQL'],
		missing: ['Python', 'Power BI'],
		other: ['Excel'],
		language: 'en',
		missing_details: [],
		...over,
	};
}

export function makeConfig(over: Partial<Config> = {}): Config {
	return {
		keywords: ['SQL', 'C#|.NET'],
		search_roles: [],
		search_skills: [],
		exclude_keywords: ['senior'],
		location: 'Polska',
		max_pages: 2,
		headless: true,
		sources: {
			justjoin: { enabled: true, name: 'justjoin.it' },
			solidjobs: {
				enabled: false,
				name: 'solid.jobs',
				list_urls: ['https://solid.jobs/{kw}'],
				link_pattern: '/offer/',
			},
		},
		cv_profiles: [
			{ id: 'cv1', name: 'Data', roles: ['Data Engineer'], skills: ['SQL'], years: 1, level: 'junior' },
		],
		cv_details: makeCvDetails(),
		my_voivodeships: ['swietokrzyskie'],
		alive_check: { after_scrape: true, hours: 24 },
		rules: [
			{
				id: 'b2b',
				name: 'Tylko B2B',
				enabled: true,
				when: { contract_only: ['b2b'] },
				action: { status: 'rejected' },
			},
		],
		blacklist: { titles: ['magazynier'], companies: [], phrases: [] },
		rules_auto: true,
		home: { name: 'Jędrzejów' },
		travel: { after_scrape: true },
		followup_days: 14,
		saved_views: [],
		requirements: makeRequirements(),
		notify: {
			enabled: false,
			smtp_host: '',
			smtp_port: 587,
			security: 'starttls',
			username: '',
			password: '',
			password_set: false,
			from_addr: '',
			to: '',
			on_rules: true,
			min_fit: 0,
			panel_url: 'http://127.0.0.1:5055',
		},
		google: {
			top_offers: false,
			top_count: 10,
			calendar: false,
			scan_inbox: false,
			scan_days: 14,
			time_zone: 'Europe/Warsaw',
		},
		...over,
	};
}
