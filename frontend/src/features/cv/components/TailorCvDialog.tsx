import { useState } from 'react';
import { Link } from 'react-router';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/shared/components/ui/dialog';
import { CheckField } from '@/shared/components/CheckField';
import { useDownloadTailoredCv } from '@/features/cv/api/mutations/useDownloadTailoredCv';
import { useTailoredCvPreview } from '@/features/cv/api/queries/useTailoredCvPreview';
import type { CvDetailsField } from '@/features/cv/types/cvDetails';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { TailoredCvFile } from '@/features/cv/types/tailoredCv';
import type { Offer } from '@/features/offers/types/offer';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	profileId: CvProfile['id'];
	onClose: () => void;
}

const FIELD_LABELS: Record<CvDetailsField, TextKey> = {
	full_name: 'full name',
	email: 'e-mail',
	experience: 'experience',
};

/** Hands the downloaded file to the browser ("Save as" / Downloads). */
function saveFile({ blob, fileName }: TailoredCvFile) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(url);
}

const toggled = (list: CvProfile['skills'], skill: string, on: boolean) =>
	on ? [...list, skill] : list.filter(s => s !== skill);

/** A CV made for one offer: your matching skills first, plus the asked-for skills you confirm you have. */
export function TailorCvDialog({ offer, profileId, onClose }: Props) {
	const preview = useTailoredCvPreview(offer.uid, profileId);
	const download = useDownloadTailoredCv();
	const [ticked, setTicked] = useState<CvProfile['skills']>([]);
	const [saveSkills, setSaveSkills] = useState(false);

	const p = preview.data;
	const missingDetails = (p?.missing_details ?? []).map(f => t(FIELD_LABELS[f])).join(', ');
	const needsDetails = missingDetails !== '';
	const hasMatched = (p?.matched.length ?? 0) > 0;
	const hasMissing = (p?.missing.length ?? 0) > 0;
	const hasOther = (p?.other.length ?? 0) > 0;
	const hasTicked = ticked.length > 0;
	const canDownload = !!p && !needsDetails && !download.isPending;
	const loadError = preview.error ? t('Could not load: {message}', { message: preview.error.message }) : '';

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	const submit = () => {
		if (!p) return;
		download.mutate(
			{ uid: offer.uid, body: { profile: p.profile, skills: ticked, save_skills: saveSkills && hasTicked } },
			{
				onSuccess: file => {
					saveFile(file);
					toast.success(t('CV saved: {name}', { name: file.fileName }));
					onClose();
				},
				onError: e => toast.error(t('CV not made: {message}', { message: e.message })),
			},
		);
	};

	return (
		<Dialog open onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-xl'>
				<DialogHeader>
					<DialogTitle className='line-clamp-2'>
						{t('Tailor CV: {title}', { title: p?.headline ?? offer.title })}
					</DialogTitle>
					<DialogDescription>
						{offer.company} · {t('profile {name}', { name: p?.profile_name ?? '…' })} ·{' '}
						{t('Word file you can still edit')}
					</DialogDescription>
				</DialogHeader>
				{preview.isPending && <Loader2 className='mx-auto size-5 animate-spin' aria-label={t('loading')} />}
				{loadError && <p role='alert'>{loadError}</p>}
				{p && (
					<section className='stack-md text-sm'>
						{needsDetails && (
							<p role='alert' className='rounded-lg border border-amber-500/50 bg-amber-500/10 p-2'>
								{t('Fill in your {fields} in', { fields: missingDetails })}{' '}
								<Link to='/cv' className='underline underline-offset-2' onClick={onClose}>
									{t('My CVs → Details for generated CVs')}
								</Link>
								{t(' first.')}
							</p>
						)}
						<section className='stack-xs' aria-label={t('Your skills this offer asks for')}>
							<h4 className='font-semibold'>{t('Your skills this offer asks for – listed first')}</h4>
							{hasMatched ? (
								<ul className='cluster gap-1'>
									{p.matched.map(s => (
										<li key={s}>
											<Badge variant='secondary'>{s}</Badge>
										</li>
									))}
								</ul>
							) : (
								<p className='text-hint'>{t('None of the offer’s skills are in this profile.')}</p>
							)}
						</section>
						{hasMissing && (
							<fieldset className='stack-xs'>
								<legend className='mb-1 font-semibold'>
									{t('Asked for, not in your profile – tick only what you really know')}
								</legend>
								{p.missing.map(s => (
									<CheckField
										key={s}
										label={s}
										checked={ticked.includes(s)}
										onChange={on => setTicked(cur => toggled(cur, s, on))}
									/>
								))}
							</fieldset>
						)}
						{hasOther && (
							<p className='text-hint'>
								{t('Also listed, after them: {skills}.', { skills: p.other.join(', ') })}
							</p>
						)}
						{hasTicked && (
							<CheckField
								label={t('Also add the ticked skills to the profile “{name}”', {
									name: p.profile_name,
								})}
								title={t('Your match scores will count them from now on')}
								checked={saveSkills}
								onChange={setSaveSkills}
							/>
						)}
					</section>
				)}
				<DialogFooter>
					<Button type='button' onClick={submit} disabled={!canDownload}>
						{download.isPending ? <Loader2 className='animate-spin' /> : <Download />}{' '}
						{t('Download CV (.docx)')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
