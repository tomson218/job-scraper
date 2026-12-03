import { useState } from 'react';
import { Eye, Loader2, ScanSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { usePreviewRules } from '@/features/rules/api/rules';
import type { RulePreviewItem, RulesPreview, RulesPreviewBody } from '@/features/rules/types/rules';
import { countOf } from '@/shared/common/countOf';

const sampleText = (s: RulePreviewItem['samples'][number]) => (s.company ? `${s.title} (${s.company})` : s.title);
const hasMore = (r: RulePreviewItem) => r.count > r.samples.length;
const samplesText = (r: RulePreviewItem) => r.samples.map(sampleText).join(' · ') + (hasMore(r) ? ' …' : '');

/** "Preview: what will the rules do?" – computed on the unsaved form, changes nothing in the offers. */
export function RulesPreviewPanel({ body }: { body: RulesPreviewBody }) {
	const preview = usePreviewRules();
	const alive = useStartAlive();
	const [data, setData] = useState<RulesPreview | null>(null);

	const run = () => preview.mutate(body, { onSuccess: setData, onError: e => toast.error(e.message) });
	const uncheckedUids = data?.unchecked_uids ?? [];
	const hasUnchecked = uncheckedUids.length > 0;
	const checkedNow = Math.min(uncheckedUids.length, MAX_ALIVE_UIDS);
	const checkFirst = () =>
		alive.mutate(uncheckedUids, {
			onSuccess: r =>
				r.started
					? toast(`Checking ${countOf(checkedNow, 'offer')} – then click "Preview" again`)
					: toast.warning('Another task is running – try again in a moment'),
		});

	return (
		<section className='grid gap-2 rounded-xl border border-dashed p-3.5' aria-label='Rules preview'>
			<p className='flex flex-wrap items-center gap-2'>
				<Button type='button' variant='secondary' size='sm' onClick={run} disabled={preview.isPending}>
					{preview.isPending ? <Loader2 className='animate-spin' /> : <Eye />} Preview: what will the rules
					do?
				</Button>
				<small className='text-xs text-muted-foreground'>
					computed from the unsaved form – nothing changes in the offers
				</small>
			</p>
			{data && (
				<>
					<p className='text-sm'>
						The rules will look at <b>{data.candidates}</b> offers (new, not starred, not touched by rules)
						and change <b>{data.total}</b>.
					</p>
					{hasUnchecked && (
						<p className='flex flex-wrap items-center gap-2 text-sm text-muted-foreground'>
							{uncheckedUids.length} of them have no checked page content yet (years of experience,
							excluding phrases).
							<Button
								type='button'
								variant='outline'
								size='sm'
								onClick={checkFirst}
								disabled={alive.isPending}>
								<ScanSearch /> Check them first
							</Button>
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
