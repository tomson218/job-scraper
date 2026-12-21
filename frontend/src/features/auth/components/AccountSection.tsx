import { LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { useLogout } from '@/features/auth/api/mutations/useLogout';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { isAdmin } from '@/features/auth/model/role';
import { useSaveLanguage } from '@/features/settings/api/mutations/useSaveLanguage';
import { Field, Section } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { isLanguage, LANGUAGE_NAMES, LANGUAGES } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';
import { useLanguage } from '@/shared/translations/useLanguage';

/**
 * Settings → Account: who is logged in, the panel language and the way to the login page. /login sends a logged-in
 * user straight back, so the link logs out first; ProtectedRoute then opens /login and brings the user back here.
 */
export function AccountSection() {
	const { data: user } = useCurrentUser();
	const roleText = isAdmin(user)
		? t('Admin – you can fetch, check and correct the offers every account shares')
		: t('User – you change your own statuses, stars and notes');
	const logout = useLogout();
	const language = useLanguage();
	const saveLanguage = useSaveLanguage();

	const handleSwitchAccount = () => logout.mutate(undefined, { onError: e => toast.error(e.message) });
	const handleLanguage = (value: string) => {
		if (isLanguage(value)) saveLanguage.mutate(value);
	};

	return (
		<Section title={t('Account')}>
			<p className='text-sm'>
				{t('Logged in as')} <strong>{user?.email}</strong>
			</p>
			<p className='text-sm'>
				{t('Role:')} {roleText}
			</p>
			<Field
				label={t('Panel language')}
				hint={t('Saved to your account and applied at once – unsaved changes on this page are discarded.')}
				className='max-w-xs'>
				<Select value={language} onValueChange={handleLanguage}>
					<SelectTrigger className='w-full' aria-label={t('Panel language')}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{LANGUAGES.map(l => (
							<SelectItem key={l} value={l} lang={l}>
								{LANGUAGE_NAMES[l]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			<p>
				<Button
					type='button'
					variant='link'
					className='h-auto px-0'
					disabled={logout.isPending}
					onClick={handleSwitchAccount}>
					<LogIn /> {t('Log in with another account')}
				</Button>
			</p>
		</Section>
	);
}
