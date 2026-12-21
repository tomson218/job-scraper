import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME, initialDateTime, isDateOnly } from '@/features/google/lib/suggestionDate';

describe('initialDateTime', () => {
	it('keeps a full date and time', () => {
		const result = initialDateTime({ interview_at: '2026-12-24T14:30' });
		const expected = '2026-12-24T14:30';

		expect(result).toBe(expected);
	});

	it('adds the default time to a date without one', () => {
		const result = initialDateTime({ interview_at: '2026-12-24' });
		const expected = `2026-12-24T${DEFAULT_TIME}`;

		expect(result).toBe(expected);
	});

	it('leaves a missing date empty', () => {
		const result = initialDateTime({ interview_at: '' });
		const expected = '';

		expect(result).toBe(expected);
	});
});

describe('isDateOnly', () => {
	it('tells a day from a day with a time', () => {
		const result = [isDateOnly('2026-12-24'), isDateOnly('2026-12-24T09:00'), isDateOnly('')];
		const expected = [true, false, false];

		expect(result).toEqual(expected);
	});
});
