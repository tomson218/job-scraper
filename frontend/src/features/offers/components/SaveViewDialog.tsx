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
import { t } from '@/shared/translations/translate';

interface Props {
	onSave: (name: string) => void;
	onClose: () => void;
}

/** Asks for the name of the current filters (mounted only while open, so it starts empty). */
export function SaveViewDialog({ onSave, onClose }: Props) {
	const [name, setName] = useState<string>('');
	const value = name.trim();
	return (
		<Dialog open onOpenChange={onClose}>
			<DialogContent>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						if (value) onSave(value);
					}}>
					<DialogHeader>
						<DialogTitle>{t('Save this view')}</DialogTitle>
						<DialogDescription>
							{t('The section and filters you see now. A view with the same name is replaced.')}
						</DialogDescription>
					</DialogHeader>
					<Input
						autoFocus
						maxLength={60}
						value={name}
						aria-label={t('View name')}
						placeholder={t('e.g. Remote junior data, 9k+')}
						onChange={e => setName(e.target.value)}
					/>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button type='submit' disabled={!value}>
							{t('Save view')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
