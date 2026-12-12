import { LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { useLogout } from '@/features/auth/api/mutations/useLogout';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { Section } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';

/**
 * Settings → Account: who is logged in and the way to the login page. /login sends a logged-in user straight back,
 * so the link logs out first; ProtectedRoute then opens /login and brings the user back here afterwards.
 */
export function AccountSection() {
	const { data: user } = useCurrentUser();
	const logout = useLogout();

	const handleSwitchAccount = () => logout.mutate(undefined, { onError: e => toast.error(e.message) });

	return (
		<Section title='Account'>
			<p className='text-sm'>
				Logged in as <strong>{user?.email}</strong>
			</p>
			<p>
				<Button
					type='button'
					variant='link'
					className='h-auto px-0'
					disabled={logout.isPending}
					onClick={handleSwitchAccount}>
					<LogIn /> Log in with another account
				</Button>
			</p>
		</Section>
	);
}
