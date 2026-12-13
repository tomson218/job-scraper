import { useState } from 'react';
import { Bookmark, X } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { SaveViewDialog } from '@/features/offers/components/SaveViewDialog';
import { offersPath } from '@/features/offers/filters/url';
import { withView, withoutView } from '@/features/offers/lib/savedViews';
import type { Filters } from '@/features/offers/types/filters';
import type { SavedView } from '@/features/offers/types/savedView';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { t } from '@/shared/i18n/translate';

/** Saved filter views: one click opens them; "Save view" names the current filters. */
export function SavedViews({ filters }: { filters: Filters }) {
	const config = useConfig();
	const save = useSaveConfig();
	const [isNaming, setNaming] = useState<boolean>(false);
	const views = config.data?.saved_views ?? [];
	const isLoading = !config.data;

	const store = (next: SavedView[], message: string) =>
		save.mutate(
			{ saved_views: next },
			{
				onSuccess: () => toast.success(message),
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);
	const add = (name: string) => {
		store(withView(views, { name, path: offersPath(filters) }), t('View "{name}" saved', { name }));
		setNaming(false);
	};

	return (
		<nav className='flex flex-wrap items-center gap-2 pt-2' aria-label={t('Saved views')}>
			{views.map(v => (
				<span key={v.name} className='inline-flex items-center rounded-full border bg-card text-sm'>
					<Link className='py-0.5 pl-3 hover:underline' to={v.path}>
						{v.name}
					</Link>
					<Button
						variant='ghost'
						size='icon-sm'
						className='size-6 rounded-full'
						aria-label={t('Delete view {name}', { name: v.name })}
						onClick={() => store(withoutView(views, v.name), t('View "{name}" deleted', { name: v.name }))}>
						<X />
					</Button>
				</span>
			))}
			<Button variant='ghost' size='sm' disabled={isLoading} onClick={() => setNaming(true)}>
				<Bookmark /> {t('Save view')}
			</Button>
			{isNaming && <SaveViewDialog onSave={add} onClose={() => setNaming(false)} />}
		</nav>
	);
}
