import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useUploadCvFile } from '@/features/cv/api/mutations/useUploadCvFile';
import { MAX_CV_PROFILES } from '@/features/cv/model/limits';
import { useCvRoles } from '@/features/cv/api/queries/useCvRoles';
import { DEFAULT_ROLE_LIMITS, roleChoices } from '@/features/cv/model/roles';
import type { RoleLimits } from '@/features/cv/model/roles';
import { blankProfile } from '@/features/cv/model/profile';
import type { ProfilesUpdate } from '@/features/cv/model/profile';
import { FilePickButton } from '@/features/cv/components/CvFile';
import { CvProfileCard } from '@/features/cv/components/CvProfileCard';
import { CvTextExtract } from '@/features/cv/components/CvTextExtract';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { t } from '@/shared/translations/translate';

/** Edits CV profiles (up to 20): positions, skills, level + the CV file to send. */

export function CvEditor({ profiles, update }: { profiles: CvProfile[]; update: ProfilesUpdate }) {
	const uploadNew = useUploadCvFile();
	const { data: roleOptions } = useCvRoles();
	const full = profiles.length >= MAX_CV_PROFILES;
	// a title added in one profile can be ticked in the others too
	const choices = roleChoices(
		roleOptions?.roles ?? [],
		profiles.flatMap(p => p.roles),
	);
	const limits: RoleLimits = roleOptions ?? DEFAULT_ROLE_LIMITS;
	const upd = (id: CvProfile['id'], patch: Partial<CvProfile> | ((p: CvProfile) => Partial<CvProfile>)) =>
		update(prev =>
			prev.map(p => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)),
		);

	const add = () =>
		update(prev => (prev.length >= MAX_CV_PROFILES ? prev : [...prev, blankProfile(`CV ${prev.length + 1}`)]));

	/** "Dodaj CV z pliku": a new profile named after the file, with skills recognised in its content. */
	const addFromFile = (file: File) => {
		if (full) return;
		const p = blankProfile(file.name.replace(/\.[^.]+$/, '') || `CV ${profiles.length + 1}`);
		uploadNew.mutate(
			{ profileId: p.id, file },
			{
				onSuccess: r => {
					update(prev => [...prev, { ...p, file: r.file, skills: r.skills }]);
					toast.success(t('Added profile "{name}"', { name: p.name }), {
						description: t('Recognised skills: {skills}', { skills: r.skills.join(', ') || t('none') }),
					});
				},
				onError: e => toast.error(t('File not uploaded: {message}', { message: e.message })),
			},
		);
	};

	return (
		<>
			<ul className='grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]' aria-label={t('CV profiles')}>
				{profiles.map((p, i) => (
					<li key={p.id}>
						<CvProfileCard
							profile={p}
							index={i}
							roleChoices={choices}
							roleLimits={limits}
							onChange={patch => upd(p.id, patch)}
							onRemove={() => update(prev => prev.filter(x => x.id !== p.id))}
						/>
					</li>
				))}
			</ul>

			<menu className='flex flex-wrap items-start gap-2' aria-label={t('Adding CV profiles')}>
				<li>
					<Button type='button' variant='outline' size='sm' disabled={full} onClick={add}>
						<Plus /> {t('Add profile')}
					</Button>
				</li>
				<li>
					<FilePickButton label={t('Add a CV from a file')} busy={uploadNew.isPending} onPick={addFromFile} />
				</li>
				<li className='self-center text-xs text-muted-foreground'>
					{profiles.length}/{MAX_CV_PROFILES}
				</li>
			</menu>

			<CvTextExtract profiles={profiles} onSkills={(id, skills) => upd(id, { skills })} />
		</>
	);
}
