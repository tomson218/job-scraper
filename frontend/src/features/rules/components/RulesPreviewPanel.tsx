import { useState } from 'react';
import { Eye, Loader2, ScanSearch } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { usePreviewRules } from '@/features/rules/api/rules';
import type { RulePreviewItem, RulesPreview, RulesPreviewBody } from '@/features/rules/types/rules';

const sampleText = (s: RulePreviewItem['samples'][number]) => (s.company ? `${s.title} (${s.company})` : s.title);
const hasMore = (r: RulePreviewItem) => r.count > r.samples.length;
const samplesText = (r: RulePreviewItem) => r.samples.map(sampleText).join(' · ') + (hasMore(r) ? ' …' : '');

/** "Podgląd: co zrobią reguły?" – computed on the unsaved form, changes nothing in the offers. */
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
					? toast(`Sprawdzam ${checkedNow} ofert – potem kliknij „Podgląd” jeszcze raz`)
					: toast.warning('Trwa już inne zadanie – spróbuj za chwilę'),
		});

	return (
		<section className='grid gap-2 rounded-xl border border-dashed p-3.5' aria-label='Podgląd reguł'>
			<p className='flex flex-wrap items-center gap-2'>
				<Button type='button' variant='secondary' size='sm' onClick={run} disabled={preview.isPending}>
					{preview.isPending ? <Loader2 className='animate-spin' /> : <Eye />} Podgląd: co zrobią reguły?
				</Button>
				<small className='text-xs text-muted-foreground'>
					liczy na niezapisanym formularzu – nic nie zmienia w ofertach
				</small>
			</p>
			{data && (
				<>
					<p className='text-sm'>
						Reguły przejrzą <b>{data.candidates}</b> ofert (nowe, bez gwiazdki, nieruszane przez reguły) i
						zmienią <b>{data.total}</b>.
					</p>
					{hasUnchecked && (
						<p className='flex flex-wrap items-center gap-2 text-sm text-muted-foreground'>
							{uncheckedUids.length} z nich nie ma jeszcze sprawdzonej treści (lata doświadczenia, frazy
							wykluczające).
							<Button
								type='button'
								variant='outline'
								size='sm'
								onClick={checkFirst}
								disabled={alive.isPending}>
								<ScanSearch /> Sprawdź je najpierw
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
