import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useSendTestEmail } from '@/features/settings/api/mutations/useSendTestEmail';
import type { Draft } from '@/features/settings/types/draft';
import type { NotifyConfig, SmtpSecurity } from '@/features/settings/types/notify';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

const SECURITY: [SmtpSecurity, string][] = [
	['starttls', 'STARTTLS (port 587)'],
	['ssl', 'SSL/TLS (port 465)'],
	['none', 'bez szyfrowania'],
];

const isPasswordSet = (n: NotifyConfig) => !!n.password_set;

/** Settings → email notifications after every fetch (also from refresh.bat / the Docker scheduler). */
export function NotifySection({ draft: d, onChange }: Props) {
	const test = useSendTestEmail();
	const n = d.notify;
	const update = (patch: Partial<NotifyConfig>) => onChange({ notify: { ...n, ...patch } });
	const passwordHint = isPasswordSet(n)
		? 'zapisane – zostaw puste, żeby nie zmieniać'
		: 'dla Gmaila: hasło aplikacji';
	const sendTest = () =>
		test.mutate(undefined, {
			onSuccess: r => toast.success(`Wysłano testowy e-mail do ${r.to}`),
			onError: e => toast.error('Nie wysłano: ' + e.message),
		});

	return (
		<Section title='Powiadomienia e-mail' hint='po każdym pobraniu – o nowych ofertach wartych uwagi'>
			<SwitchRow checked={n.enabled} onChange={enabled => update({ enabled })} label='Wysyłaj powiadomienia' />
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Serwer SMTP' className='w-56'>
					<Input
						placeholder='np. smtp.gmail.com'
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
				<Field label='Szyfrowanie'>
					<select
						className='h-9 rounded-md border bg-background px-2 text-sm'
						value={n.security}
						onChange={e => update({ security: e.target.value as SmtpSecurity })}>
						{SECURITY.map(([key, label]) => (
							<option key={key} value={key}>
								{label}
							</option>
						))}
					</select>
				</Field>
			</p>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Login' className='w-64'>
					<Input autoComplete='off' value={n.username} onChange={e => update({ username: e.target.value })} />
				</Field>
				<Field label='Hasło' hint={passwordHint} className='w-64'>
					<Input
						type='password'
						autoComplete='new-password'
						value={n.password}
						onChange={e => update({ password: e.target.value })}
					/>
				</Field>
			</p>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Wyślij do' className='w-64'>
					<Input type='email' value={n.to} onChange={e => update({ to: e.target.value })} />
				</Field>
				<Field label='Nadawca (opcjonalnie)' hint='puste = login' className='w-64'>
					<Input value={n.from_addr} onChange={e => update({ from_addr: e.target.value })} />
				</Field>
				<Field label='Adres panelu w e-mailu' hint='np. http://127.0.0.1:8080 w Dockerze' className='w-64'>
					<Input value={n.panel_url} onChange={e => update({ panel_url: e.target.value })} />
				</Field>
			</p>
			<SwitchRow
				checked={n.on_rules}
				onChange={on_rules => update({ on_rules })}
				label='Oferty, które reguła dodała do ulubionych lub ciekawych'
			/>
			<Field label='Także oferty z dopasowaniem CV od (%)' hint='0 = nie wysyłaj według dopasowania'>
				<Input
					type='number'
					min={0}
					max={100}
					className='w-24'
					value={n.min_fit}
					onChange={e => update({ min_fit: Number(e.target.value) || 0 })}
				/>
			</Field>
			<p className='flex flex-wrap items-center gap-2'>
				<Button type='button' variant='outline' size='sm' disabled={test.isPending} onClick={sendTest}>
					{test.isPending ? <Loader2 className='animate-spin' /> : <Mail />} Wyślij testowy e-mail
				</Button>
				<small className='text-xs text-muted-foreground'>
					używa zapisanych ustawień – najpierw kliknij „Zapisz”. Hasło jest przechowywane w data/config.json.
				</small>
			</p>
		</Section>
	);
}
