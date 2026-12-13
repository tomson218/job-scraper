import type { SavedView } from '@/features/offers/types/savedView';

const isSameName = (view: SavedView, name: string) => view.name.toLowerCase() === name.toLowerCase();

/** Adds the view at the end; a view with the same name is replaced. */
export function withView(views: SavedView[], view: SavedView): SavedView[] {
	return [...withoutView(views, view.name), view];
}

export function withoutView(views: SavedView[], name: string): SavedView[] {
	return views.filter(v => !isSameName(v, name));
}
