// App routes (React Router). The same routes are used by main.tsx (browser) and tests (createMemoryRouter).
import { Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '@/app/AppLayout';
import { NotFoundPage } from '@/app/NotFoundPage';
import { StatisticsPage } from '@/features/applications/pages/StatisticsPage';
import { AuthLayout } from '@/features/auth/components/AuthLayout';
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { CvPage } from '@/features/cv/pages/CvPage';
import { MarketPage } from '@/features/market/pages/MarketPage';
import { OffersPage } from '@/features/offers/pages/OffersPage';
import { RequirementsPage } from '@/features/requirements/pages/RequirementsPage';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';

export const routes: RouteObject[] = [
	// public routes (guests only) – a logged-in user is sent on to the panel
	{
		element: <AuthLayout />,
		children: [
			{ path: 'login', element: <LoginPage /> },
			{ path: 'register', element: <RegisterPage /> },
		],
	},
	// protected routes: everything except /login and /register needs a logged-in user (a guest goes to /login)
	{
		element: <ProtectedRoute />,
		children: [
			{
				element: <AppLayout />,
				children: [
					{ index: true, element: <Navigate to='/offers/active' replace /> },
					{ path: 'offers', element: <Navigate to='/offers/active' replace /> },
					/** :tab = fresh | active | starred | interesting | applied | rejected | hidden | all; filters and page in ?query */
					{ path: 'offers/:tab', element: <OffersPage /> },
					{ path: 'cv', element: <CvPage /> },
					{ path: 'requirements', element: <RequirementsPage /> },
					{ path: 'market', element: <MarketPage /> },
					{ path: 'statistics', element: <StatisticsPage /> },
					{ path: 'settings', element: <SettingsPage /> },
					{ path: '*', element: <NotFoundPage /> },
				],
			},
		],
	},
];
