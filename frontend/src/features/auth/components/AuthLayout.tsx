import { Navigate, Outlet, useLocation } from 'react-router';
import { BriefcaseBusiness } from 'lucide-react';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { afterLoginPath } from '@/features/auth/model/redirect';
import { PageState } from '@/shared/components/Page';
import { t } from '@/shared/translations/translate';

/** Frame of /login and /register. A logged-in user is sent on (back to the page they wanted). */
export function AuthLayout() {
	const location = useLocation();
	const { data: user, error, isPending } = useCurrentUser();

	if (user) return <Navigate to={afterLoginPath(location.state)} replace />;

	return (
		<main className='auth-page'>
			<header className='flex items-center justify-center gap-3'>
				<span
					className='grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm'
					aria-hidden='true'>
					<BriefcaseBusiness className='size-5' />
				</span>
				<h1 className='text-xl font-semibold tracking-tight'>{t('Job offers')}</h1>
			</header>
			{isPending ? <PageState error={error} /> : <Outlet />}
		</main>
	);
}
