import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';

/** A message instead of the list: nothing found or loading failed, with an optional way out (a button). */
export function EmptyState({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
	return (
		<section className='flex flex-col items-center gap-1.5 px-3 py-16 text-center text-muted-foreground'>
			<Inbox className='mb-2 size-8' aria-hidden='true' />
			<h2 className='text-lg font-semibold text-foreground'>{title}</h2>
			<p>{children}</p>
			{action && <p className='mt-3'>{action}</p>}
		</section>
	);
}
