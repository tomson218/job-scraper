// Roles and skills picked in Settings → Search (the backend expands them: scraper/settings/search_phrases.py).
import type { CategoryLeaf, CategoryNode } from '@/shared/common/categories';

const nodes = (tree: CategoryNode[]): CategoryLeaf[] => tree.flatMap(c => [c, ...c.subcategories]);

/** The job titles the chosen roles are searched by, in order, each once. */
export function roleTitles(tree: CategoryNode[], chosen: string[]): string[] {
	const byKey = new Map(nodes(tree).map(n => [n.key, n.titles ?? []]));
	return [...new Set(chosen.flatMap(key => byKey.get(key) ?? []))];
}

/** The dictionary skills not chosen yet, in the dictionary's order. */
export const unchosen = (skillNames: string[], chosen: string[]) => skillNames.filter(name => !chosen.includes(name));
