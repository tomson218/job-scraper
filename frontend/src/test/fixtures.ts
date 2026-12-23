// Test data – shapes match the backend responses (settings: @/test/settingsFixtures).
import type { ApplicationStats } from '@/features/applications/types/applicationStats';
import type { Pace } from '@/features/applications/types/pace';
import type { User } from '@/features/auth/types/user';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { Meta } from '@/features/meta/types/meta';
import type { Offer } from '@/features/offers/types/offer';
import type { SkillGaps } from '@/features/market/types/skillGaps';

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
		skill_names: ['Docker', 'Power BI', 'Python', 'React', 'SQL'],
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
		categories: [
			{
				key: 'data',
				name: 'Data & BI',
				titles: ['Data Specialist', 'Specjalista ds. danych'],
				count: 2,
				subcategories: [
					{
						key: 'data.analyst',
						name: 'Data Analyst',
						titles: ['Data Analyst', 'Analityk danych', 'Analityczka danych'],
						count: 1,
					},
					{ key: 'data.database', name: 'Database / SQL', titles: ['SQL Developer'], count: 1 },
				],
			},
			{
				key: 'backend',
				name: 'Backend',
				titles: ['Backend Developer', 'Programista Backend'],
				count: 1,
				subcategories: [
					{
						key: 'backend.python',
						name: 'Python',
						titles: ['Python Developer', 'Programista Python'],
						count: 1,
					},
					{ key: 'backend.java', name: 'Java', titles: ['Java Developer', 'Programista Java'], count: 0 },
				],
			},
			{
				key: 'warehouse',
				name: 'Warehouse & Logistics',
				titles: ['Warehouse Worker', 'Magazynier'],
				count: 0,
				subcategories: [
					{
						key: 'warehouse.worker',
						name: 'Warehouse worker',
						titles: ['Warehouse Worker', 'Magazynier'],
						count: 0,
					},
				],
			},
			{ key: 'other', name: 'Other', titles: [], count: 1, subcategories: [] },
		],
		followup_days: 14,
		last_rules: null,
		home: 'Jędrzejów',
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
