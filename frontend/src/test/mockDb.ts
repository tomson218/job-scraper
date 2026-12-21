// State of the backend mock (MSW) – tests can prepare it before rendering (e.g. 320 offers); reset before each test.
import type { CvFileInfo, CvProfile } from '@/features/cv/types/cvProfile';
import type { TailoredCvRequest } from '@/features/cv/types/tailoredCv';
import type { Salaries } from '@/features/market/types/salaries';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { OfferEvent } from '@/features/offers/types/history';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferText } from '@/features/offers/types/offerText';
import type { User } from '@/features/auth/types/user';
import type { Section } from '@/features/sections/types/section';
import {
	idleJob,
	makeApplicationStats,
	makePace,
	makeOffer,
	makeSkillGaps,
	makeUser,
	TEST_PASSWORD,
} from '@/test/fixtures';
import { makeConfig, makeTailoredCvPreview } from '@/test/settingsFixtures';
import { makeGoogleState } from '@/test/googleFixtures';
import type { CalendarSync } from '@/shared/common/calendarSync';

/** API path matching VITE_API_BASE_URL from .env (jsdom: http://localhost:3000). */
export const api = (path: string) => `${import.meta.env.VITE_API_BASE_URL}${path}`;

/** Backend mock state – tests can prepare it before rendering (e.g. 320 offers). */
export const db = {
	offers: [] as Offer[],
	/** saved offer page texts by uid (GET /offers/:uid/text) */
	offerTexts: {} as Record<string, OfferText>,
	/** application timelines by uid (GET /offers/:uid/history) */
	offerHistory: {} as Record<string, OfferEvent[]>,
	applicationStats: makeApplicationStats(),
	pace: makePace(),
	/** uids sent by the last POST /alive (undefined = all offers due for a check) */
	lastAliveUids: undefined as string[] | undefined,
	salaries: { rows: [], min_offers: 5 } as Salaries,
	/** GET /market/skills response and the parameters of the last request */
	skillGaps: makeSkillGaps(),
	lastMarketParams: '',
	config: makeConfig(),
	cvFiles: {} as Record<CvProfile['id'], CvFileInfo>,
	/** GET /cv/tailor/:uid (missing_details is computed from config.cv_details) and the last POST body */
	tailorPreview: makeTailoredCvPreview(),
	lastTailorRequest: undefined as TailoredCvRequest | undefined,
	lastSeenAt: '',
	job: idleJob as JobStatus,
	/** logged-in user (null = a guest – the panel sends them to /login) */
	user: makeUser() as User | null,
	/** registered accounts: e-mail -> password */
	accounts: {} as Record<string, string>,
	/** the user's sections and the uids in each (GET /sections, the `section` filter) */
	sections: [] as Omit<Section, 'count'>[],
	sectionItems: {} as Record<Section['id'], Offer['uid'][]>,
	/** Google integration (GET /google/status, interview suggestions...) */
	google: makeGoogleState(),
	/** what PATCH /offers/:uid says about Google Calendar */
	calendarSync: {} as CalendarSync,
};

export function resetDb() {
	db.offers = [
		makeOffer({
			uid: 'a',
			title: 'Junior SQL Developer',
			company: 'Alfa',
			status: 'new',
			category: 'data',
			subcategory: 'data.database',
		}),
		makeOffer({
			uid: 'b',
			title: 'Python Developer',
			category: 'backend',
			subcategory: 'backend.python',
			company: 'Beta',
			status: 'new',
			starred: 1,
			source: 'pracuj',
			remote: 1,
		}),
		makeOffer({
			uid: 'c',
			title: 'Data Analyst',
			category: 'data',
			subcategory: 'data.analyst',
			company: 'Gamma',
			status: 'interesting',
			salary_month_min: 10000,
			salary_month_max: 14000,
			salary_currency: 'PLN',
			salary_period: 'month',
			cv_ranking: [
				{
					profile: 'cv1',
					profile_name: 'Data',
					score: 82,
					matched: ['SQL', 'Python'],
					missing: ['Power BI'],
					has_file: true,
				},
				{
					profile: 'cv2',
					profile_name: 'Web',
					score: 31,
					matched: [],
					missing: ['SQL', 'Python'],
					has_file: false,
				},
			],
		}),
	];
	db.config = makeConfig();
	db.offerTexts = {};
	db.offerHistory = {};
	db.salaries = { rows: [], min_offers: 5 };
	db.applicationStats = makeApplicationStats();
	db.pace = makePace();
	db.lastAliveUids = undefined;
	db.skillGaps = makeSkillGaps();
	db.lastMarketParams = '';
	db.cvFiles = {};
	db.tailorPreview = makeTailoredCvPreview();
	db.lastTailorRequest = undefined;
	db.lastSeenAt = '';
	db.job = { ...idleJob };
	db.user = makeUser();
	db.accounts = { [makeUser().email]: TEST_PASSWORD };
	db.sections = [];
	db.sectionItems = {};
	db.google = makeGoogleState();
	db.calendarSync = {};
}
