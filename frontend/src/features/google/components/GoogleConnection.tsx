import { Link2, Loader2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useConnectGoogle } from '@/features/google/api/mutations/useConnectGoogle';
import { useDisconnectGoogle } from '@/features/google/api/mutations/useDisconnectGoogle';
import type { GoogleStatus } from '@/features/google/types/googleStatus';
import { t } from '@/shared/translations/translate';

/** How to create the OAuth client – shown until data/google_client_secret.json exists. */
function SetupSteps({ redirectUri }: { redirectUri: GoogleStatus['redirect_uri'] }) {
	return (
		<section className='stack-xs text-sm' aria-label={t('How to set up Google')}>
			<p>{t('Google is not set up yet. Once, in Google Cloud Console:')}</p>
			<ol className='list-decimal stack-xs pl-5'>
				<li>{t('create a project and enable the Gmail API and the Google Calendar API,')}</li>
				<li>{t('set up the OAuth consent screen (External) and add your Gmail address as a test user,')}</li>
				<li>{t('create an OAuth client ID (Web application) with this authorized redirect URI:')}</li>
			</ol>
			<code className='code-field'>{redirectUri}</code>
			<p>{t('Download its JSON, save it as data/google_client_secret.json and reload this page.')}</p>
			<p className='text-hint'>
				{t(
					'While the consent screen is in "Testing", Google ends the sign-in after 7 days – publish it ("In production") to stay connected.',
				)}
			</p>
		</section>
	);
}

/** Connect / disconnect the account's Google account. */
export function GoogleConnection({ status }: { status: GoogleStatus }) {
	const connect = useConnectGoogle();
	const disconnect = useDisconnectGoogle();
	const startConnecting = () =>
		connect.mutate(undefined, {
			onError: e => toast.error(t('Google not connected: {message}', { message: e.message })),
		});
	const stopConnection = () =>
		disconnect.mutate(undefined, { onSuccess: () => toast.success(t('Google disconnected')) });

	if (!status.configured) return <SetupSteps redirectUri={status.redirect_uri} />;
	if (!status.connected)
		return (
			<p className='cluster'>
				<Button type='button' size='sm' disabled={connect.isPending} onClick={startConnecting}>
					{connect.isPending ? <Loader2 className='animate-spin' /> : <Link2 />} {t('Connect Google')}
				</Button>
				<small className='text-hint'>
					{t('Google asks you to allow sending and reading mail and calendar events.')}
				</small>
			</p>
		);
	return (
		<p className='cluster'>
			<span>{t('Connected as {email}', { email: status.email })}</span>
			<Button type='button' variant='outline' size='sm' disabled={disconnect.isPending} onClick={stopConnection}>
				<Unlink /> {t('Disconnect')}
			</Button>
		</p>
	);
}
