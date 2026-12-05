import { PageHeader, PageState } from '@/shared/components/Page';
import { useApplicationStats } from '@/features/applications/api/queries/useApplicationStats';
import { ApplicationTable } from '@/features/applications/components/ApplicationTable';
import type { ApplicationStats } from '@/features/applications/types/applicationStats';

const hasApplications = (stats: ApplicationStats) => stats.total.applications > 0;

function Report({ stats }: { stats: ApplicationStats }) {
	if (!hasApplications(stats)) {
		return <p className='py-6 text-muted-foreground'>No applications yet – mark an offer as applied.</p>;
	}
	const total = [{ ...stats.total, key: 'all', name: 'All applications' }];
	return (
		<>
			<ApplicationTable title='Total' groups={total} />
			<ApplicationTable title='By job board' groups={stats.by_source} />
			<ApplicationTable title='By CV profile' groups={stats.by_cv} />
		</>
	);
}

/** The /statistics view – what happened to the applications. */
export function StatisticsPage() {
	const report = useApplicationStats();
	return (
		<main className='mx-auto grid max-w-6xl gap-4 px-4 pb-24 sm:px-7'>
			<PageHeader
				title='Statistics'
				description='How many applications got a reply (including interviews and rejections), by job board and CV profile. Percentages are of the applications in that row.'
			/>
			{report.data ? <Report stats={report.data} /> : <PageState error={report.error} />}
		</main>
	);
}
