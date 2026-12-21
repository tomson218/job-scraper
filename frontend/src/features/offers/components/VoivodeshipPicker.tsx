import { ChevronDown } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { cn } from '@/shared/lib/utils';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { toggle } from '@/shared/common/toggle';
import { t } from '@/shared/translations/translate';

interface Props {
	filters: Filters;
	update: FiltersUpdate;
}

const isNothingPicked = (names: string[]) => names.length === 0;
const isShortList = (names: string[]) => names.length <= 2;

/** "all", "A, B" or "3 selected" – the text on the button. */
function describeRegions(names: string[]): string {
	if (isNothingPicked(names)) return t('all');
	if (isShortList(names)) return names.join(', ');
	return t('{count} selected', { count: names.length });
}

/** Voivodeship filter: a popover with the list, a "my regions" shortcut. */
export function VoivodeshipPicker({ filters, update }: Props) {
	const { data: meta } = useMeta();
	const regionNameByKey = Object.fromEntries(meta?.voivodeships ?? []);
	const offerCountByRegion = meta?.stats.by_voivodeship ?? {};
	const myRegionKeys = meta?.my_voivodeships ?? [];
	const selectedNames = filters.voi.map(key => regionNameByKey[key] ?? key);
	const selectionText = describeRegions(selectedNames);
	const quickPicks = [
		{ label: t('my regions'), regions: myRegionKeys },
		{ label: t('clear'), regions: [] },
	];

	const handleQuickPick = (regions: string[]) => update({ voi: regions });
	const handleRegionToggle = (key: string) => update({ voi: toggle(filters.voi, key) });

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button
					variant='outline'
					size='sm'
					className={cn('bg-card', selectedNames.length && 'border-primary bg-accent')}>
					<span className='font-semibold'>{t('Region')}</span>
					<span className='text-muted-foreground'>{selectionText}</span>
					<ChevronDown className='text-muted-foreground' />
				</Button>
			</PopoverTrigger>
			<PopoverContent align='start' className='w-[440px] max-w-[calc(100vw-2rem)]'>
				<menu className='mb-2 flex gap-3' aria-label={t('Quick pick')}>
					{quickPicks.map(({ label, regions }) => (
						<li key={label}>
							<Button
								variant='link'
								size='sm'
								className='h-auto p-0'
								onClick={() => handleQuickPick(regions)}>
								{label}
							</Button>
						</li>
					))}
				</menu>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-1.5'
					aria-label={t('Regions')}>
					{meta?.voivodeships.map(([key, name]) => (
						<CheckField
							key={key}
							checked={filters.voi.includes(key)}
							onChange={() => handleRegionToggle(key)}
							label={
								<>
									<span className={cn(myRegionKeys.includes(key) && 'font-semibold')}>{name}</span>
									{offerCountByRegion[key] ? (
										<span className='text-hint'>{offerCountByRegion[key]}</span>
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
