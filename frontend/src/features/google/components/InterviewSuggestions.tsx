import { Loader2, MailSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useScanInterviews } from '@/features/google/api/mutations/useScanInterviews';
import { useInterviewSuggestions } from '@/features/google/api/queries/useInterviewSuggestions';
import { SuggestionRow } from '@/features/google/components/SuggestionRow';
import { t } from '@/shared/translations/translate';

/** Interviews found in Gmail, waiting for the user's decision, and "Read Gmail now". */
export function InterviewSuggestions() {
	const list = useInterviewSuggestions(true);
	const scan = useScanInterviews();
	const suggestions = list.data?.suggestions ?? [];
	const hasSuggestions = suggestions.length > 0;

	const readNow = () =>
		scan.mutate(undefined, {
			onSuccess: r =>
				toast.success(
					t(
						'Read {messages} e-mails, {count} new suggestion|Read {messages} e-mails, {count} new suggestions',
						{
							messages: r.messages,
							count: r.suggested,
						},
					),
				),
			onError: e => toast.error(t('Gmail not read: {message}', { message: e.message })),
		});

	return (
		<section className='stack-sm' aria-label={t('Interview suggestions')}>
			<p className='cluster'>
				<strong>{t('Interview suggestions')}</strong>
				<Button type='button' variant='outline' size='sm' disabled={scan.isPending} onClick={readNow}>
					{scan.isPending ? <Loader2 className='animate-spin' /> : <MailSearch />} {t('Read Gmail now')}
				</Button>
			</p>
			{hasSuggestions ? (
				<ul className='stack-sm'>
					{suggestions.map(s => (
						<SuggestionRow key={s.id} suggestion={s} />
					))}
				</ul>
			) : (
				<p className='text-hint'>
					{t('No interview invitations waiting – e-mails from companies you applied to show up here.')}
				</p>
			)}
		</section>
	);
}
