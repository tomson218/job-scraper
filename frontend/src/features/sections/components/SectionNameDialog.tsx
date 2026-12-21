import { useState } from 'react';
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
import { MAX_SECTION_NAME } from '@/features/sections/lib/sectionName';
import { t } from '@/shared/translations/translate';

interface Props {
	open: boolean;
	title: string;
	description: string;
	/** the name the field starts with (renaming) */
	initialName: string;
	busy: boolean;
	onSubmit: (name: string) => void;
	onClose: () => void;
}

/** Asks for a section name – making a new section or renaming one. */
export function SectionNameDialog({ open, title, description, initialName, busy, onSubmit, onClose }: Props) {
	const [name, setName] = useState(initialName);
	// a freshly opened dialog starts from initialName (state adjusted during render, not in an effect)
	const [wasOpen, setWasOpen] = useState(open);
	if (open !== wasOpen) {
		setWasOpen(open);
		setName(initialName);
	}
	const canSave = name.trim() !== '' && !busy;

	const handleOpenChange = (next: boolean) => {
		if (!next) onClose();
	};

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-md'>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						if (canSave) onSubmit(name.trim());
					}}>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogHeader>
					<Input
						autoFocus
						value={name}
						maxLength={MAX_SECTION_NAME}
						aria-label={t('Section name')}
						placeholder={t('e.g. To ask about, Remote shortlist…')}
						onChange={e => setName(e.target.value)}
					/>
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
