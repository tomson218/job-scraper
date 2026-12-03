import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';

/** A message instead of the list: nothing found or loading failed. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className='flex flex-col items-center gap-1.5 px-3 py-16 text-center text-muted-foreground'>
			<Inbox className='mb-2 size-8' aria-hidden='true' />
			<h2 className='text-lg font-semibold text-foreground'>{title}</h2>
			<p>{children}</p>
		</section>
	);
}
