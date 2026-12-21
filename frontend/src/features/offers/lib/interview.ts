// The interview reminder: how soon it is. `at` is a local "YYYY-MM-DDTHH:MM".
import { locale } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';
export type InterviewTiming = 'past' | 'today' | 'tomorrow' | 'later';

export interface InterviewReminder {
	timing: InterviewTiming;
	text: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Calendar days from `now` to `date` (rounded: a day with a clock change has 23 or 25 hours). */
const daysBetween = (now: Date, date: Date) => {
	const difference = startOfDay(date) - startOfDay(now);
	return Math.round(difference / DAY_MS);
};

function timingOf(date: Date, now: Date): InterviewTiming {
	const days = daysBetween(now, date);
	if (date < now) return 'past';
	if (days === 0) return 'today';
	if (days === 1) return 'tomorrow';
	return 'later';
}

export function interviewReminder(at: string, now: Date): InterviewReminder {
	const date = new Date(at);
	const timing = timingOf(date, now);
	const time = date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
	const day = date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
	const days = daysBetween(now, date);
	const texts: Record<InterviewTiming, string> = {
		past: t('Interview was on {day}', { day }),
		today: t('Interview today {time}', { time }),
		tomorrow: t('Interview tomorrow {time}', { time }),
		later: t('Interview in {count} days: {day} {time}', { count: days, day, time }),
	};
	return { timing, text: texts[timing] };
}
