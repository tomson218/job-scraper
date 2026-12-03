import { useState } from 'react';
import { ExternalLink, FolderInput, NotebookPen, ShieldCheck, Star, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import type { BulkAction } from '@/features/offers/types/actions';
import type { OfferSelection } from '@/features/offers/types/ui';
import type { OfferStatus } from '@/features/offers/types/status';

/** Sections the selected offers can be moved to (same order as the tabs). */
const MOVE_TARGETS: { status: OfferStatus; label: (typeof STATUS_LABEL)[OfferStatus] }[] = [
	{ status: 'new', label: 'New / to review' },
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
	onAction: (a: BulkAction) => void;
}

/** Action bar for the selected offers (sticky at the bottom of the screen). */
export function BulkBar({ count, allMatching, busy, onAction }: Props) {
	const [target, setTarget] = useState<OfferStatus | ''>('');

	return (
		<aside
			aria-label='Selected offers'
			className='fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-xl border border-primary bg-card px-3 py-2 shadow-xl'>
			<menu
				role='toolbar'
				aria-label='Actions on selected'
				className='flex flex-wrap items-center justify-center gap-1.5'>
				<li>
					<output className='mr-1.5 text-sm font-semibold' aria-live='polite'>
						Selected: {count}
						{allMatching && ' (all matching)'}
					</output>
				</li>
				<li className='flex items-center gap-1'>
					<Select value={target} onValueChange={v => setTarget(v as OfferStatus)}>
						<SelectTrigger size='sm' aria-label='Move to section' className='min-w-40'>
							<FolderInput className='text-muted-foreground' />
							<SelectValue placeholder='Move to…' />
						</SelectTrigger>
						<SelectContent>
							{MOVE_TARGETS.map(t => (
								<SelectItem key={t.status} value={t.status}>
									{t.label}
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
						Move
					</Button>
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						title='Open the selected offers of this page in new tabs'
						onClick={() => onAction({ type: 'open' })}>
						<ExternalLink /> Open
					</Button>
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						disabled={busy}
						title='Add text at the end of the notes of the selected offers'
						onClick={() => onAction({ type: 'note' })}>
						<NotebookPen /> Add note
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' disabled={busy} onClick={() => onAction({ type: 'star' })}>
						<Star className='fill-current text-star' /> Star
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' disabled={busy} onClick={() => onAction({ type: 'unstar' })}>
						<Star /> Unstar
					</Button>
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						disabled={busy}
						title='Check now whether the selected offers are still online'
						onClick={() => onAction({ type: 'alive' })}>
						<ShieldCheck /> Check if still online
					</Button>
				</li>
				<li>
					<Button variant='ghost' size='sm' onClick={() => onAction({ type: 'clear' })}>
						<X /> deselect
					</Button>
				</li>
			</menu>
		</aside>
	);
}
