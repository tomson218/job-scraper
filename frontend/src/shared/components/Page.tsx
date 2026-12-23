// Shared elements of the router views (pages).
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { t } from '@/shared/translations/translate';

/** View header: title (h2 – h1 is in the app header), description and optional actions. */
export function PageHeader({
	title,
	description,
	actions,
}: {
	title: string;
	description?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<header className='flex flex-wrap items-end justify-between gap-3 py-5'>
			<hgroup>
				<h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
				{description && <p className='text-subtle'>{description}</p>}
			</hgroup>
			{actions}
		</header>
	);
}

/** Loading state or error of the view's data. */
export function PageState({ error }: { error?: Error | null }) {
	return (
		<p className='flex items-center gap-2 py-10 text-muted-foreground' role={error ? 'alert' : 'status'}>
			{error ? (
				t('Could not load data: {message}', { message: error.message })
			) : (
				<>
					<Loader2 className='size-4 animate-spin' /> {t('loading…')}
				</>
			)}
		</p>
	);
}
