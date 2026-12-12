// Response of GET /api/applications/pace.
export type PacePeriod = 'day' | 'week' | 'month';

export interface PaceBucket {
	/** first local day of the bucket, YYYY-MM-DD */
	start: string;
	/** offers found (not rejected / hidden) */
	new: number;
	/** remote ones among the new offers */
	remote: number;
	interesting: number;
	/** starred in the bucket and still starred */
	starred: number;
	applied: number;
}

export interface PaceToday {
	/** the daily goal from the settings */
	goal: number;
	new: number;
	/** min(goal, new) – the goal capped by today's new offers */
	target: number;
	applied: number;
	left: number;
}

export interface Pace {
	period: PacePeriod;
	/** oldest first, the current one last */
	buckets: PaceBucket[];
	today: PaceToday;
	/** waiting for an application: marked interesting, starred and not applied / rejected */
	backlog: { interesting: number; starred: number };
}
