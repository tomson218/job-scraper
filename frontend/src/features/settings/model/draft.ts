// The settings form keeps a local copy ("draft") – config <-> draft conversion lives here.
import { lines } from '@/shared/lib/format';
import type { Config, ConfigUpdate } from '@/features/settings/types/config';
import type { Draft } from '@/features/settings/types/draft';
import type { NotifyConfig } from '@/features/settings/types/notify';
import type { GoogleSettings } from '@/features/google/types/googleSettings';

export const toDraft = (c: Config): Draft => ({
	keywords: c.keywords.join('\n'),
	searchRoles: [...(c.search_roles ?? [])],
	searchSkills: [...(c.search_skills ?? [])],
	exclude: (c.exclude_keywords ?? []).join('\n'),
	pages: c.max_pages,
	location: c.location ?? '',
	visible: !c.headless,
	myVoi: [...(c.my_voivodeships ?? [])],
	aliveAfter: c.alive_check?.after_scrape !== false,
	aliveHours: c.alive_check?.hours ?? 24,
	sources: structuredClone(c.sources),
	rules: structuredClone(c.rules ?? []),
	rulesAuto: c.rules_auto !== false,
	blTitles: (c.blacklist?.titles ?? []).join('\n'),
	blCompanies: (c.blacklist?.companies ?? []).join('\n'),
	blPhrases: (c.blacklist?.phrases ?? []).join('\n'),
	followupDays: c.followup_days ?? 14,
	homeName: c.home?.name ?? 'Jędrzejów',
	homeLat: String(c.home?.lat ?? ''),
	homeLon: String(c.home?.lon ?? ''),
	travelAfter: c.travel?.after_scrape !== false,
	notify: { ...c.notify, password: '' },
	google: { ...c.google },
});

const toCoordinate = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

/** Without the read-only `password_set`; numbers from the form fields as numbers. */
function notifyUpdate({ password_set: _set, ...n }: NotifyConfig): NotifyConfig {
	return { ...n, smtp_port: Number(n.smtp_port) || 0, min_fit: Number(n.min_fit) || 0 };
}

/** Numbers from the form fields as numbers. */
function googleUpdate(g: GoogleSettings): GoogleSettings {
	return {
		...g,
		top_count: Number(g.top_count) || 10,
		scan_days: Number(g.scan_days) || 14,
		time_zone: g.time_zone.trim(),
	};
}

/** Draft -> PUT /api/config body (without cv_profiles – CV profiles are saved by the /cv view). */
export function toConfigUpdate(d: Draft): ConfigUpdate {
	const sources = Object.fromEntries(
		Object.entries(d.sources).map(([k, s]) => [
			k,
			{
				enabled: s.enabled,
				...(s.list_urls
					? {
							list_urls: s.list_urls.map(u => u.trim()).filter(Boolean),
							link_pattern: (s.link_pattern ?? '').trim(),
						}
					: {}),
			},
		]),
	);
	return {
		keywords: lines(d.keywords),
		search_roles: d.searchRoles,
		search_skills: d.searchSkills,
		exclude_keywords: lines(d.exclude),
		max_pages: d.pages || 2,
		location: d.location.trim(),
		headless: !d.visible,
		sources,
		my_voivodeships: d.myVoi,
		alive_check: { after_scrape: d.aliveAfter, hours: d.aliveHours || 24 },
		rules: d.rules,
		rules_auto: d.rulesAuto,
		blacklist: { titles: lines(d.blTitles), companies: lines(d.blCompanies), phrases: lines(d.blPhrases) },
		followup_days: d.followupDays || 14,
		home: { name: d.homeName.trim() || 'Jędrzejów', lat: toCoordinate(d.homeLat), lon: toCoordinate(d.homeLon) },
		travel: { after_scrape: d.travelAfter },
		notify: notifyUpdate(d.notify),
		google: googleUpdate(d.google),
	};
}
