import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { useLogout } from '@/features/auth/api/mutations/useLogout';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { Button } from '@/shared/components/ui/button';
import { t } from '@/shared/i18n/translate';

/** Header part: who is logged in and the "Log out" button. */
export function UserMenu() {
	const { data: user } = useCurrentUser();
	const logout = useLogout();

	const handleLogout = () => logout.mutate(undefined, { onError: e => toast.error(e.message) });

	return (
		<>
			<li className='text-subtle self-center'>{user?.email}</li>
			<li>
				<Button variant='ghost' disabled={logout.isPending} onClick={handleLogout}>
					<LogOut /> {t('Log out')}
				</Button>
			</li>
		</>
	);
}
