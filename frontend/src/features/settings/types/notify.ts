// Email notifications after a fetch (config.json → "notify"; POST /api/notify/test sends a test email).

export type SmtpSecurity = 'starttls' | 'ssl' | 'none';

export interface NotifyConfig {
	enabled: boolean;
	smtp_host: string;
	smtp_port: number;
	security: SmtpSecurity;
	username: NotifyConfig['smtp_host'];
	/** write-only: the API always returns '' – an empty value on save keeps the stored password */
	password: NotifyConfig['smtp_host'];
	/** read-only: a password is stored */
	password_set?: boolean;
	from_addr: NotifyConfig['smtp_host'];
	/** recipient address */
	to: NotifyConfig['smtp_host'];
	/** send offers a rule starred / marked interesting */
	on_rules: boolean;
	/** also send offers with at least this CV match in % (0 = off) */
	min_fit: number;
	/** link to the panel in the email */
	panel_url: NotifyConfig['smtp_host'];
}

/** POST /api/notify/test */
export interface TestEmailResult {
	sent: boolean;
	to: NotifyConfig['to'];
}
