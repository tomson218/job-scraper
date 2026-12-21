// Job categories ("backend") and subcategories ("backend.python"): what is chosen in the category picker.
import { label as tl } from '@/shared/translations/translate';

/** One subcategory of the tree from GET /api/meta (`count` = active offers, when known). */
export interface CategoryLeaf {
	key: string;
	name: string;
	count?: number;
	/** English and Polish job titles (a role picked in Settings → Search) */
	titles?: string[];
}

/** One main category with its subcategories ("Other" has none). */
export interface CategoryNode extends CategoryLeaf {
	subcategories: CategoryLeaf[];
}

/** The category of offers that fit no other one (the backend's `categories.OTHER`). */
export const OTHER = 'other';

/** How much of a category is chosen: all of it, some subcategories or nothing. */
export type CategoryState = 'all' | 'some' | 'none';

/** "backend.python" -> "backend"; a category key is its own parent. */
export const parentOf = (key: string) => key.split('.')[0];

export function categoryState(chosen: string[], cat: CategoryNode): CategoryState {
	if (chosen.includes(cat.key)) return 'all';
	return chosen.some(k => parentOf(k) === cat.key) ? 'some' : 'none';
}

/** A subcategory is chosen on its own or through its whole category. */
export const isSubChosen = (chosen: string[], sub: CategoryLeaf) =>
	chosen.includes(sub.key) || chosen.includes(parentOf(sub.key));

const withoutCategory = (chosen: string[], cat: CategoryNode) => chosen.filter(k => parentOf(k) !== cat.key);

/** Ticks the whole category (its separate subcategories become part of it) or unticks it with its subcategories. */
export function toggleCategory(chosen: string[], cat: CategoryNode): string[] {
	const rest = withoutCategory(chosen, cat);
	return categoryState(chosen, cat) === 'all' ? rest : [...rest, cat.key];
}

/** The subcategories of `cat` chosen after `sub` is flipped. */
function subsAfterToggle(chosen: string[], cat: CategoryNode, sub: CategoryLeaf): string[] {
	const ticked = cat.subcategories.filter(s => isSubChosen(chosen, s)).map(s => s.key);
	return ticked.includes(sub.key) ? ticked.filter(k => k !== sub.key) : [...ticked, sub.key];
}

/**
 * Flips one subcategory. Unticking one of a fully chosen category keeps its other subcategories; ticking the last
 * missing one chooses the whole category.
 */
export function toggleSub(chosen: string[], cat: CategoryNode, sub: CategoryLeaf): string[] {
	const subs = subsAfterToggle(chosen, cat, sub);
	const rest = withoutCategory(chosen, cat);
	return subs.length === cat.subcategories.length ? [...rest, cat.key] : [...rest, ...subs];
}

/** "Backend › Python" for a subcategory, "Backend" for a category, the key itself when it is unknown. */
export function categoryLabel(tree: CategoryNode[], key: string): string {
	const cat = tree.find(c => c.key === parentOf(key));
	if (!cat) return key;
	const sub = cat.subcategories.find(s => s.key === key);
	return sub ? `${tl(cat.name)} › ${tl(sub.name)}` : tl(cat.name);
}

/** "Warehouse & Logistics, Backend › Python" – the chosen keys by name. */
export const categoryLabels = (tree: CategoryNode[], keys: string[]) =>
	keys.map(key => categoryLabel(tree, key)).join(', ');

/** Every category and subcategory key -> its label, for a list that names many offers' categories. */
export function categoryNames(tree: CategoryNode[]): Record<string, string> {
	const keys = tree.flatMap(c => [c.key, ...c.subcategories.map(s => s.key)]);
	return Object.fromEntries(keys.map(key => [key, categoryLabel(tree, key)]));
}

const has = (name: string, q: string) => tl(name).toLowerCase().includes(q);

/** The categories matching a search: by the category name (all subcategories) or by some subcategory names. */
export function searchCategories(tree: CategoryNode[], query: string): CategoryNode[] {
	const q = query.trim().toLowerCase();
	if (!q) return tree;
	return tree
		.map(c => (has(c.name, q) ? c : { ...c, subcategories: c.subcategories.filter(s => has(s.name, q)) }))
		.filter(c => has(c.name, q) || c.subcategories.length > 0);
}
