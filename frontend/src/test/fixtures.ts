import type { ApplicationStats } from '@/features/applications/types/applicationStats';
import type { Pace } from '@/features/applications/types/pace';
// Test data – shapes match the backend responses.
import type { User } from '@/features/auth/types/user';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { Meta } from '@/features/meta/types/meta';
import type { Offer } from '@/features/offers/types/offer';
import type { SkillGaps } from '@/features/market/types/skillGaps';
import type { Requirements } from '@/features/requirements/types/requirements';
import type { Config } from '@/features/settings/types/config';
import type { CvDetails } from '@/features/cv/types/cvDetails';
import type { TailoredCvPreview } from '@/features/cv/types/tailoredCv';

let seq = 0;

export function makeOffer(over: Partial<Offer> = {}): Offer {
	seq += 1;
	return {
		uid: `uid-${seq}`,
		source: 'justjoin',
		url: `https://example.com/offer/${seq}`,
		title: `Oferta ${seq}`,
		company: `Firma ${seq}`,
		location: 'Kraków',
		remote: 0,
		level: null,
		salary_text: '',
		salary_month_min: null,
		salary_month_max: null,
		keywords: 'SQL',
		tags: '',
		status: 'new',
		starred: 0,
		note: '',
		published_at: null,
		first_seen: '2026-11-10T10:00:00+00:00',
		alive: null,
		also_on: [],
		variants: 0,
		contracts: [],
		employment: [],
		voivodeships: ['malopolskie'],
		fit: null,
		cv_ranking: [],
		applied_cv: null,
		...over,
	};
}

export function makeMeta(over: Partial<Meta> = {}): Meta {
	return {
		sources: [
			{ key: 'justjoin', name: 'justjoin.it', enabled: true },
			{ key: 'pracuj', name: 'pracuj.pl', enabled: true },
		],
		keywords: ['SQL', 'Python Developer'],
		skill_options: ['SQL', 'Python', 'Power BI', 'Docker'],
		voivodeships: [
			['malopolskie', 'małopolskie'],
			['swietokrzyskie', 'świętokrzyskie'],
		],
		my_voivodeships: ['swietokrzyskie'],
		contracts: [
			['uop', 'UoP'],
			['b2b', 'B2B'],
		],
		employment_types: [
			['full', 'Full-time'],
			['part', 'Part-time'],
			['temp', 'Temporary'],
		],
		cv_profiles: [
			{
				id: 'cv1',
				name: 'Data',
				file: { name: 'cv-data.pdf', size: 52000, uploaded: '2026-11-01T10:00:00+00:00' },
			},
			{ id: 'cv2', name: 'Web', file: null },
		],
		stats: {
			by_status: { new: 3, applied: 1 },
			by_source: { justjoin: 3, pracuj: 1 },
			by_voivodeship: { malopolskie: 4 },
			starred: 1,
			total: 4,
			dead: 0,
			variants: 0,
			remote: 1,
			followup: 0,
		},
		last_seen_at: '',
		runs: [],
		title_groups: [{ name: 'Magazyn', patterns: ['magazyn'], count: 2 }],
		followup_days: 14,
		last_rules: null,
		home: 'Jędrzejów',
		...over,
	};
}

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
		title_groups: [{ name: 'Magazyn', patterns: ['magazyn', 'warehouse'] }],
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
		...over,
	};
}

export function makeSkillGaps(over: Partial<SkillGaps> = {}): SkillGaps {
	return {
		offers: 10,
		skills: [
			{ skill: 'SQL', count: 8, share: 80, in_cv: true },
			{ skill: 'Docker', count: 4, share: 40, in_cv: false },
			{ skill: 'Python', count: 3, share: 30, in_cv: true },
		],
		missing: [{ skill: 'Docker', count: 4, share: 40, in_cv: false }],
		...over,
	};
}

export const idleJob: JobStatus = { running: false, done: 0, total: 0, stats: {}, log: [], phase: '', current: '' };

export function makeApplicationStats(): ApplicationStats {
	const counters = { applications: 2, replies: 1, interviews: 1, rejections: 0, waiting: 1 };
	return {
		total: counters,
		by_source: [{ key: 'olx', name: 'OLX praca', ...counters }],
		by_cv: [{ key: 'data', name: 'Data', ...counters }],
	};
}

/** The panel account the mock backend is logged in as by default. */
export const TEST_PASSWORD = 'correct horse battery';

export function makeUser(over: Partial<User> = {}): User {
	return { id: 1, email: 'tester@example.com', created_at: '2026-12-01T10:00:00', role: 'admin', ...over };
}

export function makePace(over: Partial<Pace> = {}): Pace {
	return {
		period: 'day',
		buckets: [
			{ start: '2026-12-11', new: 40, remote: 9, interesting: 6, starred: 2, applied: 5 },
			{ start: '2026-12-12', new: 6, remote: 1, interesting: 2, starred: 0, applied: 3 },
		],
		today: { goal: 10, new: 6, target: 6, applied: 3, left: 3 },
		backlog: { interesting: 31, starred: 12 },
		...over,
	};
}
