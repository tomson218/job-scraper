// Response of GET /api/market/salaries.
export interface SalaryRow {
	/** the job category's name */
	group: string;
	region: string;
	/** median monthly pay in PLN */
	typical: number;
	count: number;
}

export interface Salaries {
	rows: SalaryRow[];
	min_offers: number;
}
