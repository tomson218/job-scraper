import { PageHeader, PageState } from '@/shared/components/Page';
import { useApplicationStats } from '@/features/applications/api/queries/useApplicationStats';
import { PaceSection } from '@/features/applications/components/PaceSection';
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

/** The /statistics view – the pace of the search and what happened to the applications. */
export function StatisticsPage() {
	const report = useApplicationStats();
	return (
		<main className='page stack'>
			<PageHeader
				title='Statistics'
				description='Your pace against new offers, and how many applications got a reply (including interviews and rejections), by job board and CV profile. Percentages are of the applications in that row.'
			/>
			<PaceSection />
			{report.data ? <Report stats={report.data} /> : <PageState error={report.error} />}
		</main>
	);
}
