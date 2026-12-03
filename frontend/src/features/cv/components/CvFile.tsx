import { useRef, type ComponentProps } from 'react';
import { Download, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { cvFileUrl } from '@/features/cv/api/links';
import { useDeleteCvFile } from '@/features/cv/api/mutations/useDeleteCvFile';
import { useUploadCvFile } from '@/features/cv/api/mutations/useUploadCvFile';
import type { CvFileInfo, CvProfile, CvUploadResult } from '@/features/cv/types/cvProfile';
import type { CvFileSize, UploadCvFileVars } from '@/features/cv/types/requests';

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
			<input
				ref={input}
				type='file'
				accept={CV_ACCEPT}
				hidden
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
					toast.success(`Wgrano „${r.file.name}”`, {
						description: r.skills.length
							? `Rozpoznane umiejętności: ${r.skills.join(', ')}`
							: 'Nie rozpoznano umiejętności w treści.',
					});
				},
				onError: e => toast.error('Nie wgrano pliku: ' + e.message),
			},
		);

	return (
		<section aria-label={`Plik CV: ${profileName}`} className='grid gap-1.5 rounded-lg border border-dashed p-2'>
			{file ? (
				<p className='flex items-center gap-2 text-sm'>
					<FileText className='size-4 shrink-0 text-primary' aria-hidden='true' />
					<span className='min-w-0 flex-1 truncate' title={file.name}>
						{file.name}
					</span>
					<small className='text-xs text-muted-foreground'>{kb(file.size)}</small>
					<Button type='button' variant='ghost' size='icon-sm' asChild>
						<a href={cvFileUrl(profileId)} download aria-label={`Pobierz ${file.name}`}>
							<Download />
						</a>
					</Button>
					<Button
						type='button'
						variant='ghost'
						size='icon-sm'
						className='text-destructive'
						aria-label={`Usuń plik ${file.name}`}
						disabled={remove.isPending}
						onClick={() =>
							remove.mutate(profileId, {
								onSuccess: () => {
									onDeleted();
									toast('Usunięto plik CV');
								},
								onError: e => toast.error(e.message),
							})
						}>
						<Trash2 />
					</Button>
				</p>
			) : (
				<p className='text-xs text-muted-foreground'>
					Brak pliku – wgraj CV, które wyślesz z tym profilem (PDF, DOCX, TXT, do 10 MB).
				</p>
			)}
			<FilePickButton
				label={file ? 'Zmień plik' : 'Wgraj plik CV'}
				ariaLabel={`Plik CV dla profilu ${profileName}`}
				busy={upload.isPending}
				onPick={pick}
				variant='ghost'
			/>
		</section>
	);
}
