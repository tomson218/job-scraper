import { ChevronDown } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { cn } from '@/shared/lib/utils';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { toggle } from '@/shared/common/toggle';

interface Props {
	filters: Filters;
	update: FiltersUpdate;
}

const isNothingPicked = (names: string[]) => names.length === 0;
const isShortList = (names: string[]) => names.length <= 2;

/** "all", "A, B" or "3 selected" – the text on the button. */
function describeRegions(names: string[]): string {
	if (isNothingPicked(names)) return 'all';
	if (isShortList(names)) return names.join(', ');
	return `${names.length} selected`;
}

/** Voivodeship filter: a popover with the list, a "my regions" shortcut. */
export function VoivodeshipPicker({ filters: f, update }: Props) {
	const { data: meta } = useMeta();
	const names = Object.fromEntries(meta?.voivodeships ?? []);
	const byVoi = meta?.stats.by_voivodeship ?? {};
	const mine = meta?.my_voivodeships ?? [];
	const sel = f.voi.map(v => names[v] ?? v);
	const selectionText = describeRegions(sel);

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button variant='outline' size='sm' className={cn('bg-card', sel.length && 'border-primary bg-accent')}>
					<span className='font-semibold'>Region</span>
					<span className='text-muted-foreground'>{selectionText}</span>
					<ChevronDown className='text-muted-foreground' />
				</Button>
			</PopoverTrigger>
			<PopoverContent align='start' className='w-[440px] max-w-[calc(100vw-2rem)]'>
				<menu className='mb-2 flex gap-3' aria-label='Quick pick'>
					<li>
						<Button variant='link' size='sm' className='h-auto p-0' onClick={() => update({ voi: mine })}>
							my regions
						</Button>
					</li>
					<li>
						<Button variant='link' size='sm' className='h-auto p-0' onClick={() => update({ voi: [] })}>
							clear
						</Button>
					</li>
				</menu>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-1.5'
					aria-label='Regions'>
					{meta?.voivodeships.map(([k, label]) => (
						<CheckField
							key={k}
							checked={f.voi.includes(k)}
							onChange={() => update({ voi: toggle(f.voi, k) })}
							label={
								<>
									<span className={cn(mine.includes(k) && 'font-semibold')}>{label}</span>
									{byVoi[k] ? (
										<span className='text-xs text-muted-foreground'>{byVoi[k]}</span>
									) : null}
								</>
							}
						/>
					))}
				</fieldset>
			</PopoverContent>
		</Popover>
	);
}
