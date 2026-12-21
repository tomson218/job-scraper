import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { categoryState, isSubChosen, searchCategories, toggleCategory, toggleSub } from '@/shared/common/categories';
import type { CategoryLeaf, CategoryNode } from '@/shared/common/categories';
import { cn } from '@/shared/lib/utils';
import { label as tl, t } from '@/shared/translations/translate';

interface Props {
	/** the categories with their subcategories (GET /api/meta → categories) */
	tree: CategoryNode[];
	/** chosen category / subcategory keys */
	chosen: string[];
	onChange: (chosen: string[]) => void;
	/** the button's accessible name, e.g. "Job categories" */
	name?: string;
	className?: string;
}

/** One checkbox row: the name and, when known, the number of active offers. */
function Item({
	item,
	checked,
	onToggle,
	strong,
}: {
	item: CategoryLeaf;
	checked: boolean | 'indeterminate';
	onToggle: () => void;
	strong?: boolean;
}) {
	const id = useId();
	return (
		<span className='flex items-center gap-2'>
			<Checkbox id={id} checked={checked} onCheckedChange={onToggle} />
			<Label htmlFor={id} className={cn('flex-1 justify-between', strong ? 'font-semibold' : 'font-normal')}>
				{tl(item.name)}
				{item.count !== undefined && (
					<span className='text-xs font-normal text-muted-foreground tabular-nums'>{item.count}</span>
				)}
			</Label>
		</span>
	);
}

const CHECKED = { all: true, some: 'indeterminate', none: false } as const;

function CategoryGroup({
	cat,
	chosen,
	onChange,
}: {
	cat: CategoryNode;
	chosen: string[];
	onChange: Props['onChange'];
}) {
	return (
		<li className='grid gap-1.5'>
			<Item
				item={cat}
				strong
				checked={CHECKED[categoryState(chosen, cat)]}
				onToggle={() => onChange(toggleCategory(chosen, cat))}
			/>
			{cat.subcategories.length > 0 && (
				<ul className='grid gap-1.5 border-l pl-3 ml-2' aria-label={tl(cat.name)}>
					{cat.subcategories.map(sub => (
						<li key={sub.key}>
							<Item
								item={sub}
								checked={isSubChosen(chosen, sub)}
								onToggle={() => onChange(toggleSub(chosen, cat, sub))}
							/>
						</li>
					))}
				</ul>
			)}
		</li>
	);
}

/**
 * A compact dropdown of job categories: every category is a header checkbox (ticked = the whole category, a dash = some
 * subcategories) with its subcategories as checkboxes below. A search box narrows the list.
 */
export function CategoryPicker({ tree, chosen, onChange, name = t('Job categories'), className }: Props) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const found = searchCategories(tree, query);
	const text = chosen.length ? t('{count} chosen', { count: chosen.length }) : t('All categories');

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type='button'
					variant='outline'
					size='sm'
					role='combobox'
					aria-expanded={open}
					aria-label={name}
					className={cn('justify-between gap-2 font-normal', className)}>
					{text}
					<ChevronDown />
				</Button>
			</PopoverTrigger>
			<PopoverContent align='start' className='grid w-80 gap-2 p-2'>
				<Input
					autoFocus
					className='h-8'
					value={query}
					placeholder={t('Search categories')}
					aria-label={t('Search categories')}
					onChange={e => setQuery(e.target.value)}
				/>
				<ul className='grid max-h-80 gap-3 overflow-y-auto px-1 py-1' aria-label={name}>
					{found.map(cat => (
						<CategoryGroup key={cat.key} cat={cat} chosen={chosen} onChange={onChange} />
					))}
				</ul>
				{!found.length && <p className='px-1 text-xs text-muted-foreground'>{t('No category matches')}</p>}
				{chosen.length > 0 && (
					<Button
						type='button'
						variant='ghost'
						size='sm'
						className='justify-start'
						onClick={() => onChange([])}>
						{t('Clear the categories')}
					</Button>
				)}
			</PopoverContent>
		</Popover>
	);
}
