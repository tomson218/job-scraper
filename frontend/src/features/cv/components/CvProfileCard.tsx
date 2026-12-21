import { Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { CvFile } from '@/features/cv/components/CvFile';
import { ListArea } from '@/features/cv/components/ListArea';
import { RolePicker } from '@/features/cv/components/RolePicker';
import type { RoleLimits } from '@/features/cv/model/roles';
import { mergeSkills } from '@/features/cv/model/profile';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { Label } from '@/shared/components/ui/label';
import { t } from '@/shared/translations/translate';

interface Props {
	profile: CvProfile;
	/** position on the list, from 0 */
	index: number;
	/** job titles to tick (offered + used in any profile) */
	roleChoices: CvProfile['roles'];
	roleLimits: RoleLimits;
	onChange: (patch: Partial<CvProfile> | ((p: CvProfile) => Partial<CvProfile>)) => void;
	onRemove: () => void;
}

/** One CV profile: name, file, job titles, skills, years and level. */
export function CvProfileCard({ profile: p, index: i, roleChoices, roleLimits, onChange, onRemove }: Props) {
	return (
		<fieldset className='grid content-start gap-2.5 rounded-xl border bg-muted/30 p-3'>
			<legend className='sr-only'>{t('CV profile {number}: {name}', { number: i + 1, name: p.name })}</legend>
			<fieldset className='field-row flex-nowrap items-center gap-2'>
				<Input
					value={p.name}
					placeholder={t('Profile name, e.g. Data Engineer')}
					aria-label={t('Profile name')}
					className='font-semibold'
					onChange={e => onChange({ name: e.target.value })}
				/>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					className='text-destructive'
					aria-label={t('Delete profile {name}', { name: p.name })}
					title={t('Delete the profile (its CV file is removed when you save)')}
					onClick={onRemove}>
					<Trash2 />
				</Button>
			</fieldset>
			<CvFile
				profileId={p.id}
				profileName={p.name}
				file={p.file}
				onUploaded={r =>
					onChange(cur => ({
						file: r.file,
						skills: mergeSkills(cur.skills, r.skills).skills,
					}))
				}
				onDeleted={() => onChange({ file: null })}
			/>
			<RolePicker
				roles={p.roles}
				choices={roleChoices}
				limits={roleLimits}
				onChange={roles => onChange({ roles })}
			/>
			<ListArea
				label={t('Skills / technologies (one per line or comma-separated)')}
				rows={4}
				value={p.skills}
				onChange={skills => onChange({ skills })}
			/>
			<fieldset className='field-row flex-nowrap items-stretch gap-3'>
				<Label className='font-normal leading-normal grid gap-1 text-xs text-muted-foreground'>
					{t('Years of experience')}
					<Input
						type='number'
						min={0}
						max={40}
						step={0.5}
						className='w-24'
						value={p.years ?? 0}
						onChange={e => onChange({ years: +e.target.value || 0 })}
					/>
				</Label>
				<span className='grid flex-1 gap-1 text-xs text-muted-foreground'>
					{t('Your level')}
					<Select value={p.level} onValueChange={v => onChange({ level: v as CvProfile['level'] })}>
						<SelectTrigger className='w-full' aria-label={t('Your level')}>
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
			</fieldset>
		</fieldset>
	);
}
