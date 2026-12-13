// Response of GET /api/market/salaries.
export interface SalaryRow {
	group: string;
	region: string;
	/** median monthly pay in PLN */
	typical: number;
	count: number;
}

export interface Salaries {
	rows: SalaryRow[];
	/** number of job title groups in the settings */
	groups: number;
	min_offers: number;
}
