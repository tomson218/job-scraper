import { ChevronDown } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { cn } from '@/shared/lib/utils';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { toggle } from '@/features/offers/lib/toggle';

interface Props {
	filters: Filters;
	update: FiltersUpdate;
}

/** Voivodeship filter: a popover with the list, a "my regions" shortcut. */
export function VoivodeshipPicker({ filters: f, update }: Props) {
	const { data: meta } = useMeta();
	const names = Object.fromEntries(meta?.voivodeships ?? []);
	const byVoi = meta?.stats.by_voivodeship ?? {};
	const mine = meta?.my_voivodeships ?? [];
	const sel = f.voi.map(v => names[v] ?? v);

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button variant='outline' size='sm' className={cn('bg-card', sel.length && 'border-primary bg-accent')}>
					<span className='font-semibold'>Województwo</span>
					<span className='text-muted-foreground'>
						{!sel.length ? 'wszystkie' : sel.length <= 2 ? sel.join(', ') : `${sel.length} wybrane`}
					</span>
					<ChevronDown className='text-muted-foreground' />
				</Button>
			</PopoverTrigger>
			<PopoverContent align='start' className='w-[440px] max-w-[calc(100vw-2rem)]'>
				<menu className='mb-2 flex gap-3' aria-label='Szybki wybór'>
					<li>
						<Button variant='link' size='sm' className='h-auto p-0' onClick={() => update({ voi: mine })}>
							moje regiony
						</Button>
					</li>
					<li>
						<Button variant='link' size='sm' className='h-auto p-0' onClick={() => update({ voi: [] })}>
							wyczyść
						</Button>
					</li>
				</menu>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-1.5'
					aria-label='Województwa'>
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
