import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import type { TextKey } from '@/shared/i18n/dictionary';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useSendTestEmail } from '@/features/settings/api/mutations/useSendTestEmail';
import type { Draft } from '@/features/settings/types/draft';
import type { NotifyConfig, SmtpSecurity } from '@/features/settings/types/notify';
import { t } from '@/shared/i18n/translate';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

const SECURITY: [SmtpSecurity, TextKey][] = [
	['starttls', 'STARTTLS (port 587)'],
	['ssl', 'SSL/TLS (port 465)'],
	['none', 'no encryption'],
];

const isPasswordSet = (n: NotifyConfig) => !!n.password_set;

/** Settings → email notifications after every fetch (also from refresh.bat / the Docker scheduler). */
export function NotifySection({ draft: d, onChange }: Props) {
	const test = useSendTestEmail();
	const n = d.notify;
	const update = (patch: Partial<NotifyConfig>) => onChange({ notify: { ...n, ...patch } });
	const passwordHint = isPasswordSet(n) ? t('saved – leave empty to keep it') : t('for Gmail: an app password');
	const sendTest = () =>
		test.mutate(undefined, {
			onSuccess: r => toast.success(t('Test e-mail sent to {to}', { to: r.to })),
			onError: e => toast.error(t('Not sent: {message}', { message: e.message })),
		});

	return (
		<Section title={t('E-mail notifications')} hint={t('after every fetch – about new offers worth a look')}>
			<SwitchRow checked={n.enabled} onChange={enabled => update({ enabled })} label={t('Send notifications')} />
			<fieldset className='field-row'>
				<Field label={t('SMTP server')} className='w-56'>
					<Input
						placeholder={t('e.g. smtp.gmail.com')}
						value={n.smtp_host}
						onChange={e => update({ smtp_host: e.target.value })}
					/>
				</Field>
				<Field label='Port'>
					<Input
						inputMode='numeric'
						className='w-24'
						value={n.smtp_port}
						onChange={e => update({ smtp_port: Number(e.target.value) || 0 })}
					/>
				</Field>
				<Field label={t('Encryption')}>
					<select
						className='h-9 rounded-md border bg-background px-2 text-sm'
						value={n.security}
						onChange={e => update({ security: e.target.value as SmtpSecurity })}>
						{SECURITY.map(([key, label]) => (
							<option key={key} value={key}>
								{t(label)}
							</option>
						))}
					</select>
				</Field>
			</fieldset>
			<fieldset className='field-row'>
				<Field label='Login' className='w-64'>
					<Input autoComplete='off' value={n.username} onChange={e => update({ username: e.target.value })} />
				</Field>
				<Field label={t('Password')} hint={passwordHint} className='w-64'>
					<Input
						type='password'
						autoComplete='new-password'
						value={n.password}
						onChange={e => update({ password: e.target.value })}
					/>
				</Field>
			</fieldset>
			<fieldset className='field-row'>
				<Field label={t('Send to')} className='w-64'>
					<Input type='email' value={n.to} onChange={e => update({ to: e.target.value })} />
				</Field>
				<Field label={t('Sender (optional)')} hint={t('empty = login')} className='w-64'>
					<Input value={n.from_addr} onChange={e => update({ from_addr: e.target.value })} />
				</Field>
				<Field
					label={t('Panel address in the e-mail')}
					hint={t('e.g. http://127.0.0.1:8080 in Docker')}
					className='w-64'>
					<Input value={n.panel_url} onChange={e => update({ panel_url: e.target.value })} />
				</Field>
			</fieldset>
			<SwitchRow
				checked={n.on_rules}
				onChange={on_rules => update({ on_rules })}
				label={t('Offers a rule starred or marked interesting')}
			/>
			<Field label={t('Also offers with a CV match from (%)')} hint={t('0 = do not send by match')}>
				<Input
					type='number'
					min={0}
					max={100}
					className='w-24'
					value={n.min_fit}
					onChange={e => update({ min_fit: Number(e.target.value) || 0 })}
				/>
			</Field>
			<p className='cluster'>
				<Button type='button' variant='outline' size='sm' disabled={test.isPending} onClick={sendTest}>
					{test.isPending ? <Loader2 className='animate-spin' /> : <Mail />} {t('Send a test e-mail')}
				</Button>
				<small className='text-hint'>
					{t('uses the saved settings – click "Save" first. The password is stored in data/config.json.')}
				</small>
			</p>
		</Section>
	);
}
