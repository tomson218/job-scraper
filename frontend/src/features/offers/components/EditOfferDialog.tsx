import { useState } from 'react';
import { toast } from 'sonner';
import { Field } from '@/shared/components/FormParts';
import { OptionSelect, type SelectOption } from '@/shared/components/OptionSelect';
import { Button } from '@/shared/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { useEditOffer } from '@/features/offers/api/mutations/useEditOffer';
import { changedFields, formProblem, hasChanges, toForm, type OfferEditForm } from '@/features/offers/lib/offerEdit';
import type { Offer } from '@/features/offers/types/offer';
import type { SalaryPeriod } from '@/features/offers/types/requests';
import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const EMPTY_FORM: OfferEditForm = {
	title: '',
	company: '',
	location: '',
	level: '',
	salary_min: '',
	salary_max: '',
	salary_currency: '',
	salary_period: '',
};

const PROBLEM_TEXT: Record<NonNullable<ReturnType<typeof formProblem>>, TextKey> = {
	title: 'The title cannot be empty',
	amount: 'Salaries must be numbers of at least 0',
	range: 'The lowest salary cannot be higher than the highest',
};

const LEVEL_OPTIONS: { value: OfferEditForm['level']; label: TextKey }[] = [
	{ value: '', label: 'not stated' },
	{ value: 'junior', label: 'Junior' },
	{ value: 'mid', label: 'Mid' },
	{ value: 'senior', label: 'Senior' },
];

const PERIOD_OPTIONS: { value: SalaryPeriod; label: TextKey }[] = [
	{ value: '', label: 'not stated' },
	{ value: 'month', label: 'per month' },
	{ value: 'hour', label: 'per hour' },
	{ value: 'day', label: 'per day' },
	{ value: 'year', label: 'per year' },
];

const translated = (options: { value: string; label: TextKey }[]): SelectOption[] =>
	options.map(o => ({ value: o.value, label: t(o.label) }));

const isLevel = (value: string): value is OfferEditForm['level'] => LEVEL_OPTIONS.some(o => o.value === value);
const isPeriod = (value: string): value is SalaryPeriod => PERIOD_OPTIONS.some(o => o.value === value);

interface Props {
	offer: Offer | null;
	onClose: () => void;
}

/**
 * Admins only: correcting the shared fields of an offer (title, company, location, level, salary). Every account sees
 * the correction, and the next fetch from the job board keeps it.
 */
export function EditOfferDialog({ offer, onClose }: Props) {
	const edit = useEditOffer();
	const [form, setForm] = useState<OfferEditForm>(offer ? toForm(offer) : EMPTY_FORM);
	// another offer in the dialog -> its values (state adjusted during render, not in an effect)
	const [shown, setShown] = useState<Offer | null>(offer);
	if (offer !== shown) {
		setShown(offer);
		setForm(offer ? toForm(offer) : EMPTY_FORM);
	}

	const problem = formProblem(form);
	const isTitleMissing = problem === 'title';
	const hint = problem ? t(PROBLEM_TEXT[problem]) : t('Every account sees the correction; the next fetch keeps it.');
	const changes = offer ? changedFields(form, offer) : {};
	const canSave = !problem && hasChanges(changes) && !edit.isPending;
	const description = `${offer?.title ?? ''} – ${offer?.company ?? ''}`;

	const set = (key: keyof OfferEditForm) => (value: string) => setForm(f => ({ ...f, [key]: value }));
	const setLevel = (value: string) => {
		if (isLevel(value)) setForm(f => ({ ...f, level: value }));
	};
	const setPeriod = (value: string) => {
		if (isPeriod(value)) setForm(f => ({ ...f, salary_period: value }));
	};

	const save = () => {
		if (!offer) return;
		edit.mutate(
			{ uid: offer.uid, edit: changes },
			{
				onSuccess: () => {
					toast.success(t('Offer corrected'));
					onClose();
				},
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);
	};

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	return (
		<Dialog open={!!offer} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-lg'>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						save();
					}}>
					<DialogHeader>
						<DialogTitle>{t('Edit offer')}</DialogTitle>
						<DialogDescription className='line-clamp-2'>{description}</DialogDescription>
					</DialogHeader>
					<Field label={t('Title')}>
						<Input
							value={form.title}
							onChange={e => set('title')(e.target.value)}
							aria-invalid={isTitleMissing}
						/>
					</Field>
					<Field label={t('Company')}>
						<Input value={form.company} onChange={e => set('company')(e.target.value)} />
					</Field>
					<Field label={t('Location')}>
						<Input value={form.location} onChange={e => set('location')(e.target.value)} />
					</Field>
					<Field label={t('Level')}>
						<OptionSelect
							label={t('Level')}
							value={form.level}
							options={translated(LEVEL_OPTIONS)}
							onChange={setLevel}
						/>
					</Field>
					<fieldset className='field-row'>
						<Field label={t('Lowest salary')}>
							<Input
								inputMode='decimal'
								value={form.salary_min}
								onChange={e => set('salary_min')(e.target.value)}
							/>
						</Field>
						<Field label={t('Highest salary')}>
							<Input
								inputMode='decimal'
								value={form.salary_max}
								onChange={e => set('salary_max')(e.target.value)}
							/>
						</Field>
						<Field label={t('Currency')}>
							<Input
								value={form.salary_currency}
								maxLength={10}
								onChange={e => set('salary_currency')(e.target.value)}
							/>
						</Field>
						<Field label={t('Pay period')}>
							<OptionSelect
								label={t('Pay period')}
								value={form.salary_period}
								options={translated(PERIOD_OPTIONS)}
								onChange={setPeriod}
							/>
						</Field>
					</fieldset>
					<small className='text-hint' role='status'>
						{hint}
					</small>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button type='submit' disabled={!canSave}>
							{t('Save')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
