import { Section } from '@/shared/components/FormParts';
import { dateTime } from '@/shared/lib/format';
import type { Meta } from '@/features/meta/types/meta';
import { t } from '@/shared/translations/translate';

/** The history of recent fetches: found and new offers per job board. */
export function RunsSection({ meta }: { meta: Meta }) {
	const sourceNames = Object.fromEntries(meta.sources.map(s => [s.key, s.name]));
	return (
		<Section title={t('Recent fetches')}>
			<ol className='grid max-h-48 gap-1 overflow-auto text-sm' aria-label={t('Recent fetches')}>
				{!meta.runs.length && <li className='text-muted-foreground'>{t('Nothing has been fetched yet.')}</li>}
				{meta.runs.map(r => (
					<li key={r.finished}>
						<time dateTime={r.finished} className='font-semibold'>
							{dateTime(r.finished)}
						</time>{' '}
						—
						{Object.entries(r.stats).map(([k, x], i) => (
							<span key={k}>
								{i > 0 && ' · '}
								<span className={x.error ? 'text-destructive' : ''} title={x.error ?? ''}>
									{sourceNames[k] ?? k}: {x.error ? t('error') : `${x.found} (+${x.new})`}
								</span>
							</span>
						))}
					</li>
				))}
			</ol>
		</Section>
	);
}
