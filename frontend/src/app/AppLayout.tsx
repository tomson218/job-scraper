import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Outlet, useNavigate } from 'react-router';
import { JobProgress } from '@/features/jobs/components/JobProgress';
import { newOffersCount, useJobFinished } from '@/features/jobs/hooks/useJobFinished';
import { invalidateOfferData } from '@/features/offers/api/keys';
import { lastOffersPathFor } from '@/features/offers/filters/lastPath';
import { Header } from '@/app/Header';
import { useAccountLanguage } from '@/features/settings/hooks/useAccountLanguage';
import { LanguageBoundary } from '@/shared/translations/LanguageBoundary';
import type { JobStatus } from '@/features/jobs/types/jobStatus';

/** Shared layout of all views (logged in): the account language, header, background job progress, current view (<Outlet />). */
export function AppLayout() {
	const qc = useQueryClient();
	const navigate = useNavigate();
	const [progressVisible, setProgressVisible] = useState<boolean>(false);
	useAccountLanguage();

	// Job running -> show progress. On finish: refresh data and, if there are new offers, go to the "Nowe" tab.
	useJobFinished({
		onStart: () => setProgressVisible(true),
		onFinish: (job: JobStatus) => {
			invalidateOfferData(qc);
			if (newOffersCount(job)) navigate(lastOffersPathFor('fresh'));
		},
	});

	// the layout itself stays mounted on a language switch: the job progress and the account language are not reset
	return (
		<LanguageBoundary>
			<Header />
			{progressVisible && <JobProgress />}
			<Outlet />
		</LanguageBoundary>
	);
}
