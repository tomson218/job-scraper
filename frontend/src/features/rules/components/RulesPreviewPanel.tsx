import { useState } from 'react';
import { Eye, Loader2, ScanSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { usePreviewRules } from '@/features/rules/api/rules';
import type { RulePreviewItem, RulesPreview, RulesPreviewBody } from '@/features/rules/types/rules';
import { t } from '@/shared/translations/translate';

const sampleText = (s: RulePreviewItem['samples'][number]) => (s.company ? `${s.title} (${s.company})` : s.title);
const hasMore = (r: RulePreviewItem) => r.count > r.samples.length;
const samplesText = (r: RulePreviewItem) => r.samples.map(sampleText).join(' · ') + (hasMore(r) ? ' …' : '');

/** "Preview: what will the rules do?" – computed on the unsaved form, changes nothing in the offers. */
export function RulesPreviewPanel({ body }: { body: RulesPreviewBody }) {
	const preview = usePreviewRules();
	const alive = useStartAlive();
	/** the online check changes the shared offers – only an admin starts it */
	const admin = useIsAdmin();
	const [data, setData] = useState<RulesPreview | null>(null);

	const run = () => preview.mutate(body, { onSuccess: setData, onError: e => toast.error(e.message) });
	const uncheckedUids = data?.unchecked_uids ?? [];
	const hasUnchecked = uncheckedUids.length > 0;
	const checkedNow = Math.min(uncheckedUids.length, MAX_ALIVE_UIDS);
	const checkFirst = () =>
		alive.mutate(uncheckedUids, {
			onSuccess: r =>
				r.started
					? toast(
							t(
								'Checking {count} offer – then click "Preview" again|Checking {count} offers – then click "Preview" again',
								{ count: checkedNow },
							),
						)
					: toast.warning(t('Another task is running – try again in a moment')),
		});

	return (
		<section className='grid gap-2 rounded-xl border border-dashed p-3.5' aria-label={t('Rules preview')}>
			<p className='cluster'>
				<Button type='button' variant='secondary' size='sm' onClick={run} disabled={preview.isPending}>
					{preview.isPending ? <Loader2 className='animate-spin' /> : <Eye />}{' '}
					{t('Preview: what will the rules do?')}
				</Button>
				<small className='text-hint'>
					{t('computed from the unsaved form – nothing changes in the offers')}
				</small>
			</p>
			{data && (
				<>
					<p className='text-sm'>
						{t(
							'The rules will look at {candidates} offers (new, not starred, not touched by rules) and change {total}.',
							{
								candidates: data.candidates,
								total: data.total,
							},
						)}
					</p>
					{hasUnchecked && (
						<p className='flex flex-wrap items-center gap-2 text-sm text-muted-foreground'>
							{t(
								'{count} of them have no checked page content yet (years of experience, excluding phrases).',
								{
									count: uncheckedUids.length,
								},
							)}
							{admin && (
								<Button
									type='button'
									variant='outline'
									size='sm'
									onClick={checkFirst}
									disabled={alive.isPending}>
									<ScanSearch /> {t('Check them first')}
								</Button>
							)}
						</p>
					)}
					<ul className='grid gap-1.5 text-sm'>
						{data.rules.map(r => (
							<RulePreviewRow key={r.id} rule={r} />
						))}
					</ul>
				</>
			)}
		</section>
	);
}

function RulePreviewRow({ rule: r }: { rule: RulePreviewItem }) {
	const isUsed = r.count > 0;
	const text = samplesText(r);
	return (
		<li>
			<span className={cn('font-semibold', !isUsed && 'text-muted-foreground')}>
				{r.name}: {r.count}
			</span>
			{isUsed && <span className='text-muted-foreground'> — {text}</span>}
		</li>
	);
}
