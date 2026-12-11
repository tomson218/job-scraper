// The settings form keeps a local copy ("draft") – config <-> draft conversion lives here.
import { lines } from '@/shared/lib/format';
import type { Config, ConfigUpdate, TitleGroup } from '@/features/settings/types/config';
import type { Draft } from '@/features/settings/types/draft';
import type { NotifyConfig } from '@/features/settings/types/notify';

export const toDraft = (c: Config): Draft => ({
	keywords: c.keywords.join('\n'),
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
	groups: groupsToText(c.title_groups ?? []),
	followupDays: c.followup_days ?? 14,
	homeName: c.home?.name ?? 'Jędrzejów',
	homeLat: String(c.home?.lat ?? ''),
	homeLon: String(c.home?.lon ?? ''),
	travelAfter: c.travel?.after_scrape !== false,
	notify: { ...c.notify, password: '' },
});

const toCoordinate = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

/** [{name: "Magazyn", patterns: ["magazyn", "warehouse"]}] -> "Magazyn: magazyn | warehouse" */
export const groupsToText = (groups: TitleGroup[]) =>
	groups.map(g => `${g.name}: ${g.patterns.join(' | ')}`).join('\n');

/** Lines "Name: pattern | pattern" (without a colon: the name is the only pattern). */
export function textToGroups(text: string): TitleGroup[] {
	return lines(text)
		.map(line => {
			const i = line.indexOf(':');
			const name = (i < 0 ? line : line.slice(0, i)).trim();
			const patterns =
				i < 0
					? [name]
					: line
							.slice(i + 1)
							.split('|')
							.map(p => p.trim())
							.filter(Boolean);
			return { name, patterns: patterns.length ? patterns : [name] };
		})
		.filter(g => g.name);
}

/** Without the read-only `password_set`; numbers from the form fields as numbers. */
function notifyUpdate({ password_set: _set, ...n }: NotifyConfig): NotifyConfig {
	return { ...n, smtp_port: Number(n.smtp_port) || 0, min_fit: Number(n.min_fit) || 0 };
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
		title_groups: textToGroups(d.groups),
		followup_days: d.followupDays || 14,
		home: { name: d.homeName.trim() || 'Jędrzejów', lat: toCoordinate(d.homeLat), lon: toCoordinate(d.homeLon) },
		travel: { after_scrape: d.travelAfter },
		notify: notifyUpdate(d.notify),
	};
}
