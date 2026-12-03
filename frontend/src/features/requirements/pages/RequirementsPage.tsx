import { useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { PageHeader, PageState } from '@/shared/components/Page';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { HardRequirements } from '@/features/requirements/components/HardRequirements';
import { Preferences } from '@/features/requirements/components/Preferences';
import { fromRequirementsDraft, toRequirementsDraft } from '@/features/requirements/model/draft';
import type { RequirementsDraft } from '@/features/requirements/types/draft';
import type { Requirements } from '@/features/requirements/types/requirements';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { useConfig } from '@/features/settings/api/queries/useConfig';

const MARKDOWN_URL = '/api/requirements.md';

/** The /requirements view – what I expect from a job; the AI agent reads it from data/requirements.md. */
export function RequirementsPage() {
	const cfg = useConfig();
	const description = (
		<>
			Czego oczekujesz od pracy. Zapisuje się też do pliku <code>data/requirements.md</code> (podgląd:{' '}
			<a className='underline' href={MARKDOWN_URL} target='_blank' rel='noreferrer'>
				requirements.md
			</a>
			) – z niego korzysta agent AI (np. Claude Code), gdy pomaga Ci szukać pracy i aplikować.
		</>
	);
	return (
		<main className='mx-auto max-w-6xl px-4 pb-24 sm:px-7'>
			<PageHeader title='Moje wymagania' description={description} />
			{cfg.data ? <RequirementsForm initial={cfg.data.requirements} /> : <PageState error={cfg.error} />}
		</main>
	);
}

function RequirementsForm({ initial }: { initial: Requirements }) {
	const save = useSaveConfig();
	const contractOptions = useMeta().data?.contracts ?? [];
	const [draft, setDraft] = useState<RequirementsDraft>(() => toRequirementsDraft(initial));
	const update = (patch: Partial<RequirementsDraft>) => setDraft(d => ({ ...d, ...patch }));

	const submit = () =>
		// only the requirements – the rest of the settings stays unchanged
		save.mutate(
			{ requirements: fromRequirementsDraft(draft) },
			{
				onSuccess: cfg => {
					setDraft(toRequirementsDraft(cfg.requirements)); // show what the server kept (e.g. "abc" -> empty)
					toast.success('Zapisano wymagania');
				},
				onError: e => toast.error('Nie zapisano: ' + e.message),
			},
		);

	return (
		<form
			className='grid gap-5'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<HardRequirements draft={draft} contractOptions={contractOptions} onChange={update} />
			<Preferences draft={draft} onChange={update} />
			<footer className='sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7'>
				<Button type='button' variant='outline' onClick={() => setDraft(toRequirementsDraft(initial))}>
					<RotateCcw /> Cofnij zmiany
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} Zapisz
				</Button>
			</footer>
		</form>
	);
}
