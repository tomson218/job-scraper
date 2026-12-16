import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { CheckField } from '@/shared/components/CheckField';
import {
	addRole,
	cleanRole,
	hasRole,
	isFull,
	isNewRole,
	roleChoices,
	searchRoles,
	toggleRole,
} from '@/features/cv/model/roles';
import type { RoleLimits } from '@/features/cv/model/roles';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { t } from '@/shared/i18n/translate';

interface Props {
	/** the profile's titles */
	roles: CvProfile['roles'];
	/** the titles offered in the dropdown (search phrases + every title used in some profile) */
	choices: CvProfile['roles'];
	limits: RoleLimits;
	onChange: (roles: CvProfile['roles']) => void;
}

const isEnter = (e: KeyboardEvent) => e.key === 'Enter';

/**
 * Job titles of a CV profile: the chosen ones as chips, the rest picked from a searchable dropdown – tick any number,
 * or add the searched text as a new title. The backend tidies and checks the list again when it is saved.
 */
export function RolePicker({ roles, choices, limits, onChange }: Props) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	/** titles typed here – they stay in the dropdown even after they are unticked */
	const [typed, setTyped] = useState<CvProfile['roles']>([]);
	const options = roleChoices(choices, [...typed, ...roles]);
	const found = searchRoles(options, query);
	const full = isFull(roles, limits);
	const canCreate = isNewRole(options, query, limits.max_length) && !full;
	const createLabel = t('Add "{title}"', { title: cleanRole(query, limits.max_length) });
	const hasNoMatch = found.length === 0 && !canCreate;
	const countText = `${roles.length}/${limits.max_roles}`;
	const hasRoles = roles.length > 0;

	const create = () => {
		const title = cleanRole(query, limits.max_length);
		setTyped(prev => [...prev, title]);
		onChange(addRole(roles, title, limits));
		setQuery('');
	};
	const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (!isEnter(e)) return;
		e.preventDefault(); // the Enter key must not submit the CV form
		if (canCreate) create();
	};

	return (
		<fieldset className='grid gap-1.5 text-xs text-muted-foreground'>
			<legend className='mb-1'>
				{t('Job titles (matched against the offer title)')} <span className='tabular-nums'>{countText}</span>
			</legend>
			{hasRoles && (
				<ul className='flex flex-wrap gap-1' aria-label={t('Chosen job titles')}>
					{roles.map(role => (
						<li key={role}>
							<Badge variant='secondary' className='gap-0.5 pr-0.5 text-xs font-normal'>
								{role}
								<Button
									type='button'
									variant='ghost'
									size='icon-xs'
									className='size-4'
									aria-label={t('Remove {title}', { title: role })}
									onClick={() => onChange(roles.filter(r => r !== role))}>
									<X />
								</Button>
							</Badge>
						</li>
					))}
				</ul>
			)}
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<Button
						type='button'
						variant='outline'
						size='sm'
						role='combobox'
						aria-expanded={open}
						aria-label={t('Choose job titles…')}
						className='justify-between font-normal text-muted-foreground'>
						{t('Choose job titles…')}
						<ChevronDown />
					</Button>
				</PopoverTrigger>
				<PopoverContent align='start' className='grid w-72 gap-2 p-2'>
					<Input
						autoFocus
						className='h-8'
						value={query}
						maxLength={limits.max_length}
						placeholder={t('Search or type a new title')}
						aria-label={t('Search job titles')}
						onChange={e => setQuery(e.target.value)}
						onKeyDown={handleKeyDown}
					/>
					<ul
						className='grid max-h-60 gap-1.5 overflow-y-auto px-1'
						aria-label={t('Job titles to choose from')}>
						{found.map(role => (
							<li key={role}>
								<CheckField
									label={role}
									checked={hasRole(roles, role)}
									onChange={() => onChange(toggleRole(roles, role, limits))}
								/>
							</li>
						))}
					</ul>
					{canCreate && (
						<Button type='button' variant='ghost' size='sm' className='justify-start' onClick={create}>
							<Plus /> {createLabel}
						</Button>
					)}
					{hasNoMatch && <p className='px-1 text-xs text-muted-foreground'>{t('No job title matches')}</p>}
					{full && (
						<p className='px-1 text-xs text-muted-foreground'>
							{t('The profile has the most titles it can keep ({max}).', { max: limits.max_roles })}
						</p>
					)}
				</PopoverContent>
			</Popover>
		</fieldset>
	);
}
