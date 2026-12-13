import { describe, expect, it } from 'vitest';
import { interviewReminder } from '@/features/offers/lib/interview';

describe('interviewReminder', () => {
	it('says how soon the interview is, by calendar day', () => {
		const now = new Date('2026-12-05T23:00');
		const dates = ['2026-12-05T09:00', '2026-12-05T23:30', '2026-12-06T00:15', '2026-12-10T14:30'];

		const result = dates.map(at => interviewReminder(at, now).text);
		const expected = [
			'Interview was on 5 Dec',
			'Interview today 23:30',
			'Interview tomorrow 00:15',
			'Interview in 5 days: 10 Dec 14:30',
		];

		expect(result).toEqual(expected);
	});
});
