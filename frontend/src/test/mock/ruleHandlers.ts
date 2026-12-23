// Backend mock: automatic rules – preview, apply, undo, blocking a company.
import { http, HttpResponse } from 'msw';
import type { Offer } from '@/features/offers/types/offer';
import { api, db } from '@/test/mockDb';

/** Last rules "batch" in the mock: what was changed, so it can be undone. */
const rulesLog: { uid: string; status: Offer['status'] }[] = [];

export const ruleHandlers = [
	http.post(api('/rules/preview'), () =>
		HttpResponse.json({
			candidates: db.offers.length,
			total: 1,
			unchecked_uids: [db.offers[0]?.uid].filter(Boolean),
			rules: [
				{
					id: 'b2b',
					name: 'Tylko B2B',
					count: 1,
					samples: [{ uid: 'a', title: 'Junior SQL Developer', company: 'Alfa' }],
				},
			],
		}),
	),
	http.post(api('/rules/apply'), () => {
		const hit = db.offers.filter(o => o.status === 'new' && o.contracts.join() === 'b2b');
		rulesLog.splice(0, rulesLog.length, ...hit.map(o => ({ uid: o.uid, status: o.status })));
		hit.forEach(o => Object.assign(o, { status: 'rejected', rule_applied: 'b2b', rule_name: 'Tylko B2B' }));
		return HttpResponse.json({ batch: hit.length ? 1 : null, total: hit.length, by_rule: { b2b: hit.length } });
	}),
	http.post(api('/rules/block-company'), async ({ request }) => {
		const { company } = (await request.json()) as { company: string };
		const hit = db.offers.filter(o => o.company === company && o.status === 'new');
		hit.forEach(o => Object.assign(o, { status: 'hidden' }));
		return HttpResponse.json({ company, total: hit.length });
	}),
	http.post(api('/rules/undo'), () => {
		rulesLog.forEach(({ uid, status }) =>
			Object.assign(db.offers.find(o => o.uid === uid) ?? {}, { status, rule_applied: null, rule_name: null }),
		);
		const reverted = rulesLog.length;
		rulesLog.splice(0, rulesLog.length);
		return HttpResponse.json({ reverted, skipped: 0 });
	}),
];
