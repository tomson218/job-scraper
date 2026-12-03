import { useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { PageHeader, PageState } from '@/shared/components/Page';
import { CvEditor } from '@/features/cv/components/CvEditor';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { useConfig } from '@/features/settings/api/queries/useConfig';

/** The /cv view – CV profiles with files. For each offer the panel shows which CV fits best. */
export function CvPage() {
	const cfg = useConfig();
	return (
		<main className='mx-auto max-w-6xl px-4 pb-24 sm:px-7'>
			<PageHeader
				title='My CVs'
				description='Up to 20 profiles with CV files (PDF, DOCX, TXT). Every offer shows which CV fits it best – the "Apply" button.'
			/>
			{cfg.data ? (
				// no data-dependent `key`: after saving the form does NOT remount – otherwise mutate()'s onSuccess
				// (the "Zapisano" notification) would be lost; "Cofnij zmiany" goes back to the last saved data
				<CvForm initial={cfg.data.cv_profiles} />
			) : (
				<PageState error={cfg.error} />
			)}
		</main>
	);
}

function CvForm({ initial }: { initial: CvProfile[] }) {
	const save = useSaveConfig();
	const [profiles, setProfiles] = useState<CvProfile[]>(() => structuredClone(initial));

	const submit = () =>
		// only CV profiles – the rest of the settings stays unchanged
		save.mutate(
			{ cv_profiles: profiles },
			{
				onSuccess: () => toast.success('CV profiles saved'),
				onError: e => toast.error('Not saved: ' + e.message),
			},
		);

	return (
		<form
			className='grid gap-5'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<CvEditor profiles={profiles} update={fn => setProfiles(fn)} />
			<footer className='sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7'>
				<Button type='button' variant='outline' onClick={() => setProfiles(structuredClone(initial))}>
					<RotateCcw /> Undo changes
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} Save
				</Button>
			</footer>
		</form>
	);
}
