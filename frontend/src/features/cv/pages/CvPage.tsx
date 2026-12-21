import { useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { PageHeader, PageState } from '@/shared/components/Page';
import { CvDetailsForm } from '@/features/cv/components/CvDetailsForm';
import { CvEditor } from '@/features/cv/components/CvEditor';
import type { CvDetails } from '@/features/cv/types/cvDetails';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { t } from '@/shared/translations/translate';

/** The /cv view – CV profiles with files. For each offer the panel shows which CV fits best. */
export function CvPage() {
	const cfg = useConfig();
	return (
		<main className='page'>
			<PageHeader
				title={t('My CVs')}
				description={t(
					'Up to 20 profiles with CV files (PDF, DOCX, TXT). Every offer shows which CV fits it best – the "Apply" button.',
				)}
			/>
			{cfg.data ? (
				// no data-dependent `key`: after saving the form does NOT remount – otherwise mutate()'s onSuccess
				// (the "Zapisano" notification) would be lost; "Cofnij zmiany" goes back to the last saved data
				<CvForm initial={cfg.data.cv_profiles} initialDetails={cfg.data.cv_details} />
			) : (
				<PageState error={cfg.error} />
			)}
		</main>
	);
}

function CvForm({ initial, initialDetails }: { initial: CvProfile[]; initialDetails: CvDetails }) {
	const save = useSaveConfig();
	const [profiles, setProfiles] = useState<CvProfile[]>(() => structuredClone(initial));
	const [details, setDetails] = useState<CvDetails>(() => ({ ...initialDetails }));

	const submit = () =>
		// only CV profiles and CV details – the rest of the settings stays unchanged
		save.mutate(
			{ cv_profiles: profiles, cv_details: details },
			{
				onSuccess: () => toast.success(t('CV profiles saved')),
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);

	const undo = () => {
		setProfiles(structuredClone(initial));
		setDetails({ ...initialDetails });
	};

	return (
		<form
			className='stack-lg'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<CvEditor profiles={profiles} update={fn => setProfiles(fn)} />
			<CvDetailsForm details={details} onChange={patch => setDetails(cur => ({ ...cur, ...patch }))} />
			<footer className='sticky-bar'>
				<Button type='button' variant='outline' onClick={undo}>
					<RotateCcw /> {t('Undo changes')}
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} {t('Save')}
				</Button>
			</footer>
		</form>
	);
}
