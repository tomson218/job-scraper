// What saving an interview date did in Google Calendar – PATCH /api/offers/<uid> and accepting a suggested interview.
import { toast } from 'sonner';
import { t } from '@/shared/translations/translate';

/** Both missing when the date did not change or Google Calendar is off. */
export interface CalendarSync {
	calendar?: 'created' | 'updated' | 'removed';
	calendar_error?: string;
}

const hasCalendarError = (r: CalendarSync) => !!r.calendar_error;
const IN_CALENDAR: CalendarSync['calendar'][] = ['created', 'updated'];
const isInCalendar = (r: CalendarSync) => IN_CALENDAR.includes(r.calendar);
const isRemoved = (r: CalendarSync) => r.calendar === 'removed';

/** A toast only when Google Calendar was involved: the date is saved in the panel either way. */
export function toastCalendarSync(r: CalendarSync) {
	if (hasCalendarError(r)) {
		toast.error(t('Saved, but not in Google Calendar: {message}', { message: r.calendar_error ?? '' }));
		return;
	}
	if (isInCalendar(r)) toast.success(t('Google Calendar updated'));
	if (isRemoved(r)) toast.success(t('Removed from Google Calendar'));
}
