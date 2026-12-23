// Backend mock: metadata, settings, application statistics, the market and test e-mails.
import { http, HttpResponse } from 'msw';
import type { Pace } from '@/features/applications/types/pace';
import type { Config, ConfigUpdate } from '@/features/settings/types/config';
import { api, db } from '@/test/mockDb';
import { makeMeta } from '@/test/fixtures';

const configWithFiles = (): Config => ({
	...db.config,
	cv_profiles: db.config.cv_profiles.map(p => ({ ...p, file: db.cvFiles[p.id] ?? null })),
});

export const settingsHandlers = [
	http.get(api('/meta'), () => HttpResponse.json(makeMeta({ last_seen_at: db.lastSeenAt }))),
	http.get(api('/config'), () => HttpResponse.json(configWithFiles())),
	http.put(api('/config'), async ({ request }) => {
		const update = (await request.json()) as ConfigUpdate;
		db.config = {
			...db.config,
			...update,
			sources: { ...db.config.sources, ...(update.sources as Config['sources']) },
		};
		return HttpResponse.json(configWithFiles());
	}),
	http.get(api('/applications/stats'), () => HttpResponse.json(db.applicationStats)),
	http.get(api('/applications/pace'), ({ request }) => {
		const period = (new URL(request.url).searchParams.get('period') ?? 'day') as Pace['period'];
		const goal = db.config.daily_goal ?? 10;
		const today = { ...db.pace.today, goal, target: Math.min(goal, db.pace.today.new) };
		return HttpResponse.json({
			...db.pace,
			period,
			today: { ...today, left: Math.max(0, today.target - today.applied) },
		});
	}),
	http.get(api('/market/salaries'), () => HttpResponse.json(db.salaries)),
	http.get(api('/market/skills'), ({ request }) => {
		db.lastMarketParams = new URL(request.url).searchParams.toString();
		return HttpResponse.json(db.skillGaps);
	}),
	http.post(api('/notify/test'), () =>
		db.config.notify.smtp_host
			? HttpResponse.json({ sent: true, to: db.config.notify.to })
			: HttpResponse.json({ error: 'fill in the SMTP server and the recipient address' }, { status: 400 }),
	),
];
