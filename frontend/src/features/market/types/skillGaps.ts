// GET /api/market/skills – skills most demanded by the active offers vs the CV profiles.

export interface SkillDemand {
	skill: string;
	/** number of offers asking for the skill */
	count: number;
	/** % of the counted offers */
	share: number;
	/** the skill is in the compared CV profile(s) */
	in_cv: boolean;
}

export interface SkillGaps {
	/** number of offers counted */
	offers: number;
	skills: SkillDemand[];
	/** the most demanded skills missing from the CV (at most 10) – what to learn first */
	missing: SkillDemand[];
}

/** Report filters (empty string = no filter). */
export interface SkillGapFilters {
	/** found in the last N days, 0 = all */
	days: number;
	/** configured phrase label */
	keyword: string;
	/** job categories / subcategories (the role), [] = all offers */
	categories: string[];
	/** CV profile id, '' = all profiles */
	cv: string;
}
