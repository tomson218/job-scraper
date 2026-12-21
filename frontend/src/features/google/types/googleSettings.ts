// What the Google integration may do – per account, in the settings (config → "google").

export interface GoogleSettings {
	/** e-mail the best CV matches after every fetch (from and to the connected Gmail) */
	top_offers: boolean;
	/** how many offers the e-mail lists (1–30) */
	top_count: number;
	/** put interviews in Google Calendar */
	calendar: boolean;
	/** read Gmail for interview invitations after every fetch */
	scan_inbox: boolean;
	/** how many days back Gmail is read (1–60) */
	scan_days: number;
	/** time zone of the interview dates, e.g. Europe/Warsaw */
	time_zone: string;
}
