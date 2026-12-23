import { useState } from 'react';
import { ExternalLink, FolderInput, FolderMinus, NotebookPen, ShieldCheck, Star, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import { AddToSectionSelect } from '@/features/sections/components/AddToSectionSelect';
import type { Section } from '@/features/sections/types/section';
import type { TextKey } from '@/shared/translations/dictionary';
import type { BulkAction } from '@/features/offers/types/actions';
import type { OfferSelection } from '@/features/offers/types/ui';
import type { OfferStatus } from '@/features/offers/types/status';
import { t } from '@/shared/translations/translate';

/** Statuses the selected offers can be moved to (same order as the tabs). */
const MOVE_TARGETS: { status: OfferStatus; label: TextKey }[] = [
	{ status: 'new', label: 'Back to To review' },
	{ status: 'interesting', label: 'Interesting' },
	{ status: 'applied', label: STATUS_LABEL.applied },
	{ status: 'rejected', label: 'Rejected' },
	{ status: 'hidden', label: 'Hidden' },
];

interface Props {
	count: OfferSelection['size'];
	/** all offers matching the filters are selected (including the ones not loaded) */
	allMatching: boolean;
	busy: boolean;
	/** the user's sections (the "Add to section" list) */
	sections: Section[];
	/** the section being shown – its offers can be taken out of it */
	currentSection: Section | null;
	onAction: (a: BulkAction) => void;
}

/** Action bar for the selected offers (sticky at the bottom of the screen). */
export function BulkBar({ count, allMatching, busy, sections, currentSection, onAction }: Props) {
	const [target, setTarget] = useState<OfferStatus | ''>('');

	return (
		<aside
			aria-label={t('Selected offers')}
			className='fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-xl border border-primary bg-card px-3 py-2 shadow-xl'>
			<menu
				role='toolbar'
				aria-label={t('Actions on selected')}
				className='flex flex-wrap items-center justify-center gap-1.5'>
				<li>
					<output className='mr-1.5 text-sm font-semibold' aria-live='polite'>
						{t('Selected: {count}', { count })}
						{allMatching && t(' (all matching)')}
					</output>
				</li>
				<li className='flex items-center gap-1'>
					<Select value={target} onValueChange={v => setTarget(v as OfferStatus)}>
						<SelectTrigger size='sm' aria-label={t('Move to status')} className='min-w-40'>
							<FolderInput className='text-muted-foreground' />
							<SelectValue placeholder={t('Move to…')} />
						</SelectTrigger>
						<SelectContent>
							{MOVE_TARGETS.map(m => (
								<SelectItem key={m.status} value={m.status}>
									{t(m.label)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						size='sm'
						disabled={!target || busy}
						onClick={() => {
							if (target) {
								onAction({ type: 'move', status: target });
								setTarget('');
							}
						}}>
						{t('Move')}
					</Button>
				</li>
				<li>
					<AddToSectionSelect
						sections={sections}
						disabled={busy}
						onAdd={sectionId => onAction({ type: 'section', sectionId })}
						onNew={() => onAction({ type: 'new_section' })}
					/>
				</li>
				{currentSection && (
					<li>
						<Button
							variant='outline'
							size='sm'
							disabled={busy}
							title={t('Take the selected offers out of "{name}" (nothing else changes)', {
								name: currentSection.name,
							})}
							onClick={() => onAction({ type: 'unsection', sectionId: currentSection.id })}>
							<FolderMinus /> {t('Remove from section')}
						</Button>
					</li>
				)}
				<li>
					<Button
						variant='outline'
						size='sm'
						title={t('Open the selected offers of this page in new tabs')}
						onClick={() => onAction({ type: 'open' })}>
						<ExternalLink /> {t('Open')}
					</Button>
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						disabled={busy}
						title={t('Add text at the end of the notes of the selected offers')}
						onClick={() => onAction({ type: 'note' })}>
						<NotebookPen /> {t('Add note')}
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' disabled={busy} onClick={() => onAction({ type: 'star' })}>
						<Star className='fill-current text-star' /> {t('Star')}
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' disabled={busy} onClick={() => onAction({ type: 'unstar' })}>
						<Star /> {t('Unstar')}
					</Button>
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						disabled={busy}
						title={t('Check now whether the selected offers are still online')}
						onClick={() => onAction({ type: 'alive' })}>
						<ShieldCheck /> {t('Check if still online')}
					</Button>
				</li>
				<li>
					<Button variant='ghost' size='sm' onClick={() => onAction({ type: 'clear' })}>
						<X /> {t('Deselect')}
					</Button>
				</li>
			</menu>
		</aside>
	);
}
