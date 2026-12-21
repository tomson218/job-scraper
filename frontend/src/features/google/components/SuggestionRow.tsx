import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Field } from '@/shared/components/FormParts';
import { useDecideInterview } from '@/features/google/api/mutations/useDecideInterview';
import { initialDateTime, isDateOnly } from '@/features/google/lib/suggestionDate';
import type { InterviewSuggestion } from '@/features/google/types/interviewSuggestion';
import { toastCalendarSync } from '@/shared/common/calendarSync';
import { t } from '@/shared/translations/translate';

const offerName = (s: InterviewSuggestion) => [s.title, s.company].filter(Boolean).join(' – ');

function dateHint(s: InterviewSuggestion): string | undefined {
	if (!s.interview_at) return t('no date in the e-mail – type it');
	return isDateOnly(s.interview_at) ? t('no time in the e-mail – check it') : undefined;
}

/** One interview found in Gmail: the user confirms (or corrects) the date, or dismisses it. */
export function SuggestionRow({ suggestion: s }: { suggestion: InterviewSuggestion }) {
	const decide = useDecideInterview();
	const [at, setAt] = useState(() => initialDateTime(s));
	const isAcceptBlocked = !at || decide.isPending;
	const name = offerName(s);
	const hint = dateHint(s);

	const accept = () =>
		decide.mutate(
			{ id: s.id, interview_at: at },
			{
				onSuccess: r => {
					toast.success(t('Interview saved – good luck!'));
					toastCalendarSync(r);
				},
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);
	const dismiss = () =>
		decide.mutate({ id: s.id }, { onError: e => toast.error(t('Not saved: {message}', { message: e.message })) });

	return (
		<li className='stack-sm rounded-lg border p-3'>
			<header>
				<strong>{name}</strong>
				<p className='text-hint'>
					{s.subject} · {s.sender}
				</p>
				<p className='text-sm'>{s.snippet}</p>
			</header>
			<fieldset className='field-row items-end'>
				<Field label={t('Interview date and time')} hint={hint}>
					<Input type='datetime-local' value={at} onChange={e => setAt(e.target.value)} />
				</Field>
				<Button type='button' size='sm' disabled={isAcceptBlocked} onClick={accept}>
					<Check /> {t('Accept')}
				</Button>
				<Button type='button' size='sm' variant='outline' disabled={decide.isPending} onClick={dismiss}>
					<X /> {t('Dismiss')}
				</Button>
			</fieldset>
		</li>
	);
}
