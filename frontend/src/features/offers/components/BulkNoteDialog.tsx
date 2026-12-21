import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/shared/components/ui/dialog';
import { Textarea } from '@/shared/components/ui/textarea';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import type { Offer } from '@/features/offers/types/offer';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

/** Ready-made notes, one click away. */
const PRESETS: TextKey[] = ['Reviewed'];

const isBlank = (s: string) => s.trim() === '';
const isSkippedSome = (updated: number, total: number) => updated < total;

function doneMessage(updated: number, total: number): string {
	const skipped = isSkippedSome(updated, total) ? t(' ({count} already had it)', { count: total - updated }) : '';
	return t('Note added to {count} offer|Note added to {count} offers', { count: updated }) + skipped;
}

interface Props {
	/** the selected offers; the dialog is open when the list is not empty */
	uids: Offer['uid'][];
	onClose: () => void;
	/** after saving (e.g. clearing the selection) */
	onDone: () => void;
}

/** Adds a line to the notes of many offers – the existing notes stay, the text goes at the end. */
export function BulkNoteDialog({ uids, onClose, onDone }: Props) {
	const bulk = useBulkUpdate();
	const [text, setText] = useState<string>('');
	const isOpen = uids.length > 0;
	// a freshly opened dialog starts empty (state adjusted during render, not in an effect)
	const [wasOpen, setWasOpen] = useState<boolean>(isOpen);
	if (isOpen !== wasOpen) {
		setWasOpen(isOpen);
		setText('');
	}

	const description = t(
		'The text is added at the end of the note in {count} selected offer – nothing is overwritten.|The text is added at the end of the note in {count} selected offers – nothing is overwritten.',
		{ count: uids.length },
	);
	const canSave = !isBlank(text) && !bulk.isPending;

	const save = () => {
		bulk.mutate(
			{ uids, note_append: text.trim() },
			{
				onSuccess: r => {
					toast.success(doneMessage(r.updated, uids.length));
					onDone();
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
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-lg'>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						save();
					}}>
					<DialogHeader>
						<DialogTitle>{t('Add a note to the selected offers')}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogHeader>
					<menu className='flex flex-wrap gap-1.5' aria-label={t('Ready-made notes')}>
						{PRESETS.map(p => (
							<li key={p}>
								<Button type='button' variant='outline' size='sm' onClick={() => setText(t(p))}>
									{t(p)}
								</Button>
							</li>
						))}
					</menu>
					<Textarea
						rows={3}
						className='field-sizing-fixed'
						autoFocus
						value={text}
						onChange={e => setText(e.target.value)}
						aria-label={t('Note text')}
						placeholder={t('e.g. Reviewed, CV sent 05.12, check the salary…')}
					/>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button type='submit' disabled={!canSave}>
							{t('Add')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
