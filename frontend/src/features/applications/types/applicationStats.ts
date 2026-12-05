// Response of GET /api/applications/stats.
export interface ApplicationCounters {
	applications: number;
	/** the company answered: a reply, an interview or a rejection */
	replies: number;
	interviews: number;
	rejections: number;
	waiting: number;
}

export interface ApplicationGroup extends ApplicationCounters {
	/** job board key or CV profile id (null = CV not recorded) */
	key: string | null;
	name: string;
}

export interface ApplicationStats {
	total: ApplicationCounters;
	by_source: ApplicationGroup[];
	by_cv: ApplicationGroup[];
}
