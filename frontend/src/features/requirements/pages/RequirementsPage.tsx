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
import { t } from '@/shared/translations/translate';

const MARKDOWN_URL = '/api/requirements.md';

/** The /requirements view – what I expect from a job; the AI agent reads it from data/requirements.md. */
export function RequirementsPage() {
	const cfg = useConfig();
	const description = (
		<>
			{t('What you expect from a job. Also saved to the file')} <code>data/requirements.md</code> ({t('preview:')}{' '}
			<a className='underline' href={MARKDOWN_URL} target='_blank' rel='noreferrer'>
				requirements.md
			</a>
			) {t('– the AI agent (e.g. Claude Code) reads it when it helps you look for jobs and apply.')}
		</>
	);
	return (
		<main className='page'>
			<PageHeader title={t('My requirements')} description={description} />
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
					toast.success(t('Requirements saved'));
				},
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);

	return (
		<form
			className='stack-lg'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<HardRequirements draft={draft} contractOptions={contractOptions} onChange={update} />
			<Preferences draft={draft} onChange={update} />
			<footer className='sticky-bar'>
				<Button type='button' variant='outline' onClick={() => setDraft(toRequirementsDraft(initial))}>
					<RotateCcw /> {t('Undo changes')}
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} {t('Save')}
				</Button>
			</footer>
		</form>
	);
}
