import { useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';
import { useExtractCvSkills } from '@/features/cv/api/mutations/useExtractCvSkills';
import { mergeSkills } from '@/features/cv/model/profile';
import type { CvExtractRequest } from '@/features/cv/types/requests';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { t } from '@/shared/translations/translate';

interface Props {
	profiles: CvProfile[];
	onSkills: (id: CvProfile['id'], skills: CvProfile['skills']) => void;
}

/** "Extract skills from pasted CV text" – adds the found skills to the chosen profile. */
export function CvTextExtract({ profiles, onSkills }: Props) {
	const extract = useExtractCvSkills();
	const [cvText, setCvText] = useState<CvExtractRequest['text']>('');
	/** profile that receives skills from the pasted text (the first one by default) */
	const [targetId, setTargetId] = useState<CvProfile['id'] | null>(null);

	const runExtract = () => {
		const p = profiles.find(x => x.id === targetId) ?? profiles[0];
		if (!p) return void toast.warning(t('Add a profile first'));
		extract.mutate(cvText, {
			onSuccess: r => {
				const { skills, added } = mergeSkills(p.skills, r.skills);
				onSkills(p.id, skills);
				toast(added.length ? t('Added: {skills}', { skills: added.join(', ') }) : t('No new skills found'));
			},
			onError: e => toast.error(e.message),
		});
	};

	return (
		<Collapsible>
			<CollapsibleTrigger asChild>
				<Button type='button' variant='link' className='group px-0'>
					<ChevronRight className='transition-transform group-data-[state=open]:rotate-90' />{' '}
					{t('Extract skills from pasted CV text')}
				</Button>
			</CollapsibleTrigger>
			<CollapsibleContent className='grid gap-2 pt-1'>
				<Textarea
					rows={5}
					className='field-sizing-fixed'
					value={cvText}
					onChange={e => setCvText(e.target.value)}
					aria-label={t('CV text')}
					placeholder={t('Paste the text of your CV here (it stays on your computer)…')}
				/>
				<fieldset className='field-row items-stretch gap-2'>
					<Select
						value={(profiles.find(x => x.id === targetId) ?? profiles[0])?.id ?? ''}
						onValueChange={setTargetId}
						disabled={!profiles.length}>
						<SelectTrigger aria-label={t('Which profile')}>
							<SelectValue placeholder={t('no profiles')} />
						</SelectTrigger>
						<SelectContent>
							{profiles.map((p, i) => (
								<SelectItem key={p.id} value={p.id}>
									{t('to profile: {name}', { name: p.name || `CV ${i + 1}` })}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						type='button'
						variant='outline'
						disabled={extract.isPending || !cvText.trim()}
						onClick={runExtract}>
						{extract.isPending && <Loader2 className='animate-spin' />} {t('Add the skills found')}
					</Button>
				</fieldset>
			</CollapsibleContent>
		</Collapsible>
	);
}
