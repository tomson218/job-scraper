import { LogOut, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useLogout } from '@/features/auth/api/mutations/useLogout';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { t } from '@/shared/translations/translate';

/**
 * Header part: who is logged in (an admin gets a badge) and the "Log out" button. On a phone (`inMenu`) it moves into
 * the hamburger menu as a full button, away from the language toggle and the menu button a thumb aims for.
 */
export function UserMenu({ inMenu = false }: { inMenu?: boolean }) {
	const { data: user } = useCurrentUser();
	const logout = useLogout();
	const isAdmin = user?.role === 'admin';

	const handleLogout = () => logout.mutate(undefined, { onError: e => toast.error(e.message) });

	if (inMenu)
		return (
			<li className='flex items-center gap-2 sm:hidden'>
				<span className='text-subtle truncate'>{user?.email}</span>
				<Button variant='outline' disabled={logout.isPending} onClick={handleLogout}>
					<LogOut /> {t('Log out')}
				</Button>
			</li>
		);
	return (
		<>
			<li className='text-subtle flex items-center gap-2 border-l pl-3 max-sm:hidden'>
				{user?.email}
				{isAdmin && (
					<Badge
						variant='outline'
						className='gap-1 border-primary/50 text-primary'
						title={t('Fetches, checks and corrects the offers every account shares')}>
						<ShieldCheck className='size-3' /> {t('admin')}
					</Badge>
				)}
			</li>
			<li className='max-sm:hidden'>
				<Button variant='ghost' size='sm' disabled={logout.isPending} onClick={handleLogout}>
					<LogOut /> {t('Log out')}
				</Button>
			</li>
		</>
	);
}
