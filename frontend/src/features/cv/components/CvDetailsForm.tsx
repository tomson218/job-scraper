import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';
import { Field, Section } from '@/shared/components/FormParts';
import type { CvDetails, CvLanguage } from '@/features/cv/types/cvDetails';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

interface Props {
	details: CvDetails;
	onChange: (patch: Partial<CvDetails>) => void;
}

const LANGUAGES: { value: CvLanguage; label: TextKey }[] = [
	{ value: 'en', label: 'English' },
	{ value: 'pl', label: 'Polish' },
];

const EXPERIENCE_HINT: TextKey =
	'One job per block, blocks separated by an empty line. First line: position – company – dates; lines starting with "-" become bullet points.';

const isCvLanguage = (value: string): value is CvLanguage => LANGUAGES.some(l => l.value === value);

/** Who you are and your history – used by "Tailor CV" on an offer (the profile adds the skills). */
export function CvDetailsForm({ details: d, onChange }: Props) {
	const changeLanguage = (value: string) => {
		if (isCvLanguage(value)) onChange({ language: value });
	};

	return (
		<Section
			title={t('Details for generated CVs')}
			hint={t('used by "Tailor CV" on an offer; stays in your account')}>
			<fieldset className='field-row items-start'>
				<Field label={t('Full name')} className='min-w-56 flex-1'>
					<Input value={d.full_name} onChange={e => onChange({ full_name: e.target.value })} />
				</Field>
				<Field label='E-mail' className='min-w-56 flex-1'>
					<Input type='email' value={d.email} onChange={e => onChange({ email: e.target.value })} />
				</Field>
				<Field label={t('Phone')} className='min-w-40'>
					<Input type='tel' value={d.phone} onChange={e => onChange({ phone: e.target.value })} />
				</Field>
				<Field label={t('City')} className='min-w-40'>
					<Input value={d.location} onChange={e => onChange({ location: e.target.value })} />
				</Field>
			</fieldset>
			<fieldset className='field-row items-start'>
				<Field
					label={t('Links')}
					hint={t('One per line: LinkedIn, GitHub, portfolio')}
					className='min-w-72 flex-1'>
					<Textarea rows={3} value={d.links} onChange={e => onChange({ links: e.target.value })} />
				</Field>
				<Field
					label={t('Summary')}
					hint={t('Empty = a sentence from the profile’s years of experience')}
					className='min-w-72 flex-[2]'>
					<Textarea rows={3} value={d.summary} onChange={e => onChange({ summary: e.target.value })} />
				</Field>
			</fieldset>
			<Field label={t('Experience')} hint={t(EXPERIENCE_HINT)}>
				<Textarea
					rows={8}
					value={d.experience}
					placeholder={'Data Analyst – Alfa S.A. – 2021–2024\n- Built the sales reports in Power BI'}
					onChange={e => onChange({ experience: e.target.value })}
				/>
			</Field>
			<fieldset className='field-row items-start'>
				<Field label={t('Education')} hint={t('Same format as experience')} className='min-w-72 flex-1'>
					<Textarea rows={4} value={d.education} onChange={e => onChange({ education: e.target.value })} />
				</Field>
				<Field label={t('Languages')} hint={t('One per line, e.g. English – B2')} className='min-w-56 flex-1'>
					<Textarea rows={4} value={d.languages} onChange={e => onChange({ languages: e.target.value })} />
				</Field>
			</fieldset>
			<fieldset className='field-row items-start'>
				<Field label={t('CV language')} hint={t('Section headings')} className='min-w-40'>
					<Select value={d.language} onValueChange={changeLanguage}>
						<SelectTrigger aria-label={t('CV language')} className='w-40'>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{LANGUAGES.map(l => (
								<SelectItem key={l.value} value={l.value}>
									{t(l.label)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>
				<Field
					label={t('Consent clause')}
					hint={t('Printed small at the bottom; empty = none')}
					className='min-w-72 flex-1'>
					<Textarea rows={3} value={d.clause} onChange={e => onChange({ clause: e.target.value })} />
				</Field>
			</fieldset>
		</Section>
	);
}
