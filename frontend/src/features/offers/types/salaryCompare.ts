// The pay of an offer against the typical one of its job title group and region (monthly PLN).
export interface SalaryCompare {
	verdict: 'above' | 'below' | 'typical';
	/** percent */
	difference: number;
	group: string;
	region: string;
	typical: number;
	/** how many offers the typical pay comes from */
	count: number;
}
