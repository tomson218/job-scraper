import { Navigate, Outlet, useLocation } from 'react-router';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import type { FromState } from '@/features/auth/model/redirect';
import { PageState } from '@/shared/components/Page';

/** Protected route: every view except /login and /register. A guest goes to /login, which brings them back here afterwards. */
export function ProtectedRoute() {
	const { pathname, search } = useLocation();
	const { data: user, error, isPending } = useCurrentUser();

	if (isPending || error) {
		return (
			<main className='page'>
				<PageState error={error} />
			</main>
		);
	}
	if (!user) {
		const state: FromState = { from: { pathname, search } };
		return <Navigate to='/login' replace state={state} />;
	}
	return <Outlet />;
}
