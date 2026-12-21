import { Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { PageState } from '@/shared/components/Page';
import { useSendTopOffers } from '@/features/google/api/mutations/useSendTopOffers';
import { useGoogleStatus } from '@/features/google/api/queries/useGoogleStatus';
import { GoogleConnection } from '@/features/google/components/GoogleConnection';
import { InterviewSuggestions } from '@/features/google/components/InterviewSuggestions';
import { useGoogleCallbackNotice } from '@/features/google/hooks/useGoogleCallbackNotice';
import type { GoogleSettings } from '@/features/google/types/googleSettings';
import { t } from '@/shared/translations/translate';

interface Props {
	settings: GoogleSettings;
	onChange: (settings: GoogleSettings) => void;
}

/** What the connected Google account is used for – saved with the other settings ("Save"). */
function GoogleOptions({ settings: g, onChange }: Props) {
	const send = useSendTopOffers();
	const update = (patch: Partial<GoogleSettings>) => onChange({ ...g, ...patch });
	const sendNow = () =>
		send.mutate(undefined, {
			onSuccess: r => toast.success(t('Top {count} offers sent to {to}', { count: r.offers, to: r.to })),
			onError: e => toast.error(t('Not sent: {message}', { message: e.message })),
		});

	return (
		<>
			<SwitchRow
				checked={g.top_offers}
				onChange={top_offers => update({ top_offers })}
				label={t('E-mail me the offers that fit my CV best after every fetch')}
			/>
			<fieldset className='field-row items-end'>
				<Field label={t('How many offers')}>
					<Input
						type='number'
						min={1}
						max={30}
						className='w-24'
						value={g.top_count}
						onChange={e => update({ top_count: Number(e.target.value) || 0 })}
					/>
				</Field>
				<Button type='button' variant='outline' size='sm' disabled={send.isPending} onClick={sendNow}>
					{send.isPending ? <Loader2 className='animate-spin' /> : <Send />} {t('Send now')}
				</Button>
			</fieldset>
			<SwitchRow
				checked={g.calendar}
				onChange={calendar => update({ calendar })}
				label={t('Put interviews in Google Calendar')}
			/>
			<SwitchRow
				checked={g.scan_inbox}
				onChange={scan_inbox => update({ scan_inbox })}
				label={t('Look for interview invitations in Gmail after every fetch')}
			/>
			<fieldset className='field-row'>
				<Field label={t('Read e-mails from the last (days)')}>
					<Input
						type='number'
						min={1}
						max={60}
						className='w-24'
						value={g.scan_days}
						onChange={e => update({ scan_days: Number(e.target.value) || 0 })}
					/>
				</Field>
				<Field label={t('Time zone')} hint={t('of the interview dates')} className='w-56'>
					<Input value={g.time_zone} onChange={e => update({ time_zone: e.target.value })} />
				</Field>
			</fieldset>
			<InterviewSuggestions />
		</>
	);
}

/** Settings → Google: Gmail (top offers, interview invitations) and Google Calendar (interviews). */
export function GoogleSection(props: Props) {
	useGoogleCallbackNotice();
	const status = useGoogleStatus();
	const isConnected = !!status.data?.connected;

	return (
		<Section
			title={t('Google (Gmail and Calendar)')}
			hint={t('your own Google account – nothing is read or sent until you connect it and turn it on')}>
			{status.data ? <GoogleConnection status={status.data} /> : <PageState error={status.error} />}
			{isConnected && <GoogleOptions {...props} />}
		</Section>
	);
}
