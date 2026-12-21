import { useRef, type ComponentProps } from 'react';
import { Download, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { cvFileUrl } from '@/features/cv/api/links';
import { useDeleteCvFile } from '@/features/cv/api/mutations/useDeleteCvFile';
import { useUploadCvFile } from '@/features/cv/api/mutations/useUploadCvFile';
import type { CvFileInfo, CvProfile, CvUploadResult } from '@/features/cv/types/cvProfile';
import type { CvFileSize, UploadCvFileVars } from '@/features/cv/types/requests';
import { t } from '@/shared/translations/translate';

export const CV_ACCEPT =
	'.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';

const kb = (n: CvFileSize) =>
	n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Hidden <input type="file"> + a button that opens it. */
export function FilePickButton({
	label,
	onPick,
	busy,
	variant = 'outline',
	ariaLabel,
}: {
	label: string;
	onPick: (f: UploadCvFileVars['file']) => void;
	busy?: boolean;
	variant?: ComponentProps<typeof Button>['variant'];
	ariaLabel?: string;
}) {
	const input = useRef<HTMLInputElement>(null);
	return (
		<>
			<Input
				ref={input}
				type='file'
				accept={CV_ACCEPT}
				hidden
				className='hidden'
				aria-label={ariaLabel ?? label}
				onChange={e => {
					const f = e.target.files?.[0];
					e.target.value = ''; // allows picking the same file again
					if (f) onPick(f);
				}}
			/>
			<Button type='button' variant={variant} size='sm' disabled={busy} onClick={() => input.current?.click()}>
				{busy ? <Loader2 className='animate-spin' /> : <Upload />} {label}
			</Button>
		</>
	);
}

interface Props {
	profileId: CvProfile['id'];
	profileName: CvProfile['name'];
	file: CvFileInfo | null | undefined;
	/** after upload: file info + recognised skills (appended to the profile) */
	onUploaded: (r: CvUploadResult) => void;
	onDeleted: () => void;
}

/** The profile's CV file: upload / replace / download / delete. Saved to disk immediately (data/cv/<id>/). */
export function CvFile({ profileId, profileName, file, onUploaded, onDeleted }: Props) {
	const upload = useUploadCvFile();
	const remove = useDeleteCvFile();

	const pick = (f: File) =>
		upload.mutate(
			{ profileId, file: f },
			{
				onSuccess: r => {
					onUploaded(r);
					toast.success(t('Uploaded "{name}"', { name: r.file.name }), {
						description: r.skills.length
							? t('Recognised skills: {skills}', { skills: r.skills.join(', ') })
							: t('No skills recognised in the text.'),
					});
				},
				onError: e => toast.error(t('File not uploaded: {message}', { message: e.message })),
			},
		);

	return (
		<section
			aria-label={t('CV file: {name}', { name: profileName })}
			className='grid gap-1.5 rounded-lg border border-dashed p-2'>
			{file ? (
				<fieldset className='field-row flex-nowrap items-center gap-2 text-sm'>
					<FileText className='size-4 shrink-0 text-primary' aria-hidden='true' />
					<span className='min-w-0 flex-1 truncate' title={file.name}>
						{file.name}
					</span>
					<small className='text-hint'>{kb(file.size)}</small>
					<Button type='button' variant='ghost' size='icon-sm' asChild>
						<a href={cvFileUrl(profileId)} download aria-label={t('Download {name}', { name: file.name })}>
							<Download />
						</a>
					</Button>
					<Button
						type='button'
						variant='ghost'
						size='icon-sm'
						className='text-destructive'
						aria-label={t('Delete file {name}', { name: file.name })}
						disabled={remove.isPending}
						onClick={() =>
							remove.mutate(profileId, {
								onSuccess: () => {
									onDeleted();
									toast(t('CV file deleted'));
								},
								onError: e => toast.error(e.message),
							})
						}>
						<Trash2 />
					</Button>
				</fieldset>
			) : (
				<p className='text-hint'>
					{t('No file yet. Upload the CV you send with this profile (PDF, DOCX, TXT, up to 10 MB).')}
				</p>
			)}
			<FilePickButton
				label={file ? t('Change file') : t('Upload CV file')}
				ariaLabel={t('CV file for profile {name}', { name: profileName })}
				busy={upload.isPending}
				onPick={pick}
				variant='ghost'
			/>
		</section>
	);
}
