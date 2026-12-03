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
					className='grid gap-4'
					onSubmit={e => {
						e.preventDefault();
						if (value) onSave(value);
					}}>
					<DialogHeader>
						<DialogTitle>Save this view</DialogTitle>
						<DialogDescription>
							The section and filters you see now. A view with the same name is replaced.
						</DialogDescription>
					</DialogHeader>
					<Input
						autoFocus
						maxLength={60}
						value={name}
						aria-label='View name'
						placeholder='e.g. Remote junior data, 9k+'
						onChange={e => setName(e.target.value)}
					/>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							Cancel
						</Button>
						<Button type='submit' disabled={!value}>
							Save view
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
