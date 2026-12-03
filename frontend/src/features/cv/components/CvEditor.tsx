import { useState, type ComponentProps } from 'react';
import { ChevronRight, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/components/ui/collapsible';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';
import { lines } from '@/shared/lib/format';
import { useExtractCvSkills } from '@/features/cv/api/mutations/useExtractCvSkills';
import { useUploadCvFile } from '@/features/cv/api/mutations/useUploadCvFile';
import { MAX_CV_PROFILES } from '@/features/cv/model/limits';
import type { CvExtractRequest } from '@/features/cv/types/requests';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { CvFile, FilePickButton } from '@/features/cv/components/CvFile';

const newId = () => 'cv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const blankProfile = (name: CvProfile['name']): CvProfile => ({
	id: newId(),
	name,
	roles: [],
	skills: [],
	years: 0,
	level: 'junior',
	file: null,
});
const mergeSkills = (have: CvProfile['skills'], add: CvProfile['skills']) => {
	const lower = new Set(have.map(s => s.toLowerCase()));
	const added = add.filter(s => !lower.has(s.toLowerCase()));
	return { skills: [...have, ...added], added };
};

/** Edits CV profiles (up to 20): positions, skills, level + the CV file to send. */
type Update = (fn: (prev: CvProfile[]) => CvProfile[]) => void;

export function CvEditor({ profiles, update }: { profiles: CvProfile[]; update: Update }) {
	const extract = useExtractCvSkills();
	const uploadNew = useUploadCvFile();
	const [cvText, setCvText] = useState<CvExtractRequest['text']>('');
	/** profile that receives skills from the pasted text (the first one by default) */
	const [targetId, setTargetId] = useState<CvProfile['id'] | null>(null);
	const full = profiles.length >= MAX_CV_PROFILES;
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
					toast.success(`Added profile "${p.name}"`, {
						description: `Recognised skills: ${r.skills.join(', ') || 'none'}`,
					});
				},
				onError: e => toast.error('File not uploaded: ' + e.message),
			},
		);
	};

	const runExtract = () => {
		const p = profiles.find(x => x.id === targetId) ?? profiles[0];
		if (!p) return void toast.warning('Add a profile first');
		extract.mutate(cvText, {
			onSuccess: r => {
				const { skills, added } = mergeSkills(p.skills, r.skills);
				upd(p.id, { skills });
				toast(added.length ? `Added: ${added.join(', ')}` : 'No new skills found');
			},
			onError: e => toast.error(e.message),
		});
	};

	return (
		<>
			<ul className='grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]' aria-label='CV profiles'>
				{profiles.map((p, i) => (
					<li key={p.id}>
						<fieldset className='grid content-start gap-2.5 rounded-xl border bg-muted/30 p-3'>
							<legend className='sr-only'>
								CV profile {i + 1}: {p.name}
							</legend>
							<p className='flex items-center gap-2'>
								<Input
									value={p.name}
									placeholder='Profile name, e.g. Data Engineer'
									aria-label='Profile name'
									className='font-semibold'
									onChange={e => upd(p.id, { name: e.target.value })}
								/>
								<Button
									type='button'
									variant='ghost'
									size='icon-sm'
									className='text-destructive'
									aria-label={`Delete profile ${p.name}`}
									title='Delete the profile (its CV file is removed when you save)'
									onClick={() => update(prev => prev.filter(x => x.id !== p.id))}>
									<Trash2 />
								</Button>
							</p>
							<CvFile
								profileId={p.id}
								profileName={p.name}
								file={p.file}
								onUploaded={r =>
									upd(p.id, cur => ({
										file: r.file,
										skills: mergeSkills(cur.skills, r.skills).skills,
									}))
								}
								onDeleted={() => upd(p.id, { file: null })}
							/>
							<ListArea
								label='Job titles (one per line – matched against the offer title)'
								rows={3}
								value={p.roles}
								onChange={roles => upd(p.id, { roles })}
							/>
							<ListArea
								label='Skills / technologies (one per line or comma-separated)'
								rows={4}
								value={p.skills}
								onChange={skills => upd(p.id, { skills })}
							/>
							<p className='flex gap-3'>
								<label className='grid gap-1 text-xs text-muted-foreground'>
									Years of experience
									<Input
										type='number'
										min={0}
										max={40}
										step={0.5}
										className='w-24'
										value={p.years ?? 0}
										onChange={e => upd(p.id, { years: +e.target.value || 0 })}
									/>
								</label>
								<span className='grid flex-1 gap-1 text-xs text-muted-foreground'>
									Your level
									<Select
										value={p.level}
										onValueChange={v => upd(p.id, { level: v as CvProfile['level'] })}>
										<SelectTrigger className='w-full' aria-label='Your level'>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{(['junior', 'mid', 'senior'] as const).map(l => (
												<SelectItem key={l} value={l}>
													{l}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</span>
							</p>
						</fieldset>
					</li>
				))}
			</ul>

			<menu className='flex flex-wrap items-start gap-2' aria-label='Adding CV profiles'>
				<li>
					<Button type='button' variant='outline' size='sm' disabled={full} onClick={add}>
						<Plus /> Add profile
					</Button>
				</li>
				<li>
					<FilePickButton label='Add a CV from a file' busy={uploadNew.isPending} onPick={addFromFile} />
				</li>
				<li className='self-center text-xs text-muted-foreground'>
					{profiles.length}/{MAX_CV_PROFILES}
				</li>
			</menu>

			<Collapsible>
				<CollapsibleTrigger asChild>
					<Button type='button' variant='link' className='group px-0'>
						<ChevronRight className='transition-transform group-data-[state=open]:rotate-90' /> Extract
						skills from pasted CV text
					</Button>
				</CollapsibleTrigger>
				<CollapsibleContent className='grid gap-2 pt-1'>
					<Textarea
						rows={5}
						className='field-sizing-fixed'
						value={cvText}
						onChange={e => setCvText(e.target.value)}
						aria-label='CV text'
						placeholder='Paste the text of your CV here (it stays on your computer)…'
					/>
					<p className='flex flex-wrap gap-2'>
						<Select
							value={(profiles.find(x => x.id === targetId) ?? profiles[0])?.id ?? ''}
							onValueChange={setTargetId}
							disabled={!profiles.length}>
							<SelectTrigger aria-label='Which profile'>
								<SelectValue placeholder='no profiles' />
							</SelectTrigger>
							<SelectContent>
								{profiles.map((p, i) => (
									<SelectItem key={p.id} value={p.id}>
										to profile: {p.name || `CV ${i + 1}`}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button
							type='button'
							variant='outline'
							disabled={extract.isPending || !cvText.trim()}
							onClick={runExtract}>
							{extract.isPending && <Loader2 className='animate-spin' />} Add the skills found
						</Button>
					</p>
				</CollapsibleContent>
			</Collapsible>
		</>
	);
}

/** Textarea editing a list – keeps the raw text so commas/new lines do not vanish while typing. */
type ListValue = CvProfile['roles'] | CvProfile['skills'];

function ListArea({
	label,
	rows,
	value,
	onChange,
}: {
	label: string;
	rows: ComponentProps<'textarea'>['rows'];
	value: ListValue;
	onChange: (v: ListValue) => void;
}) {
	const [text, setText] = useState<string>(value.join('\n')); // raw textarea text
	const [synced, setSynced] = useState<ListValue>(value);
	if (value !== synced && lines(text, true).join('\n') !== value.join('\n')) {
		// external change (e.g. "Dopisz znalezione umiejętności", file upload)
		setSynced(value);
		setText(value.join('\n'));
	}
	return (
		<label className='grid gap-1 text-xs text-muted-foreground'>
			{label}
			<Textarea
				rows={rows}
				spellCheck={false}
				className='min-h-0 field-sizing-fixed font-mono text-xs text-foreground'
				value={text}
				onChange={e => {
					setText(e.target.value);
					const v = lines(e.target.value, true);
					setSynced(v);
					onChange(v);
				}}
			/>
		</label>
	);
}
