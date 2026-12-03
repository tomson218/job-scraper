import { Car, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useStartTravel } from '@/features/jobs/api/mutations/useStartTravel';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Settings → driving distance: where from (home), automatic computing, "compute now". */
export function TravelSection({ draft: d, onChange }: Props) {
	const travel = useStartTravel();
	const start = () =>
		travel.mutate(undefined, {
			onSuccess: r =>
				r.started
					? toast('Computing the commute – progress at the top of the page')
					: toast.warning('Another task is running – try again in a moment'),
			onError: e => toast.error(e.message),
		});

	return (
		<Section title='Commute' hint='distance and driving time from home to the workplace (OpenStreetMap)'>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='From (town or address)' className='w-64'>
					<Input value={d.homeName} onChange={e => onChange({ homeName: e.target.value })} />
				</Field>
				<Field label='Latitude (optional)' hint='empty = search by name'>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder='e.g. 50.64'
						value={d.homeLat}
						onChange={e => onChange({ homeLat: e.target.value })}
					/>
				</Field>
				<Field label='Longitude (optional)'>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder='e.g. 20.30'
						value={d.homeLon}
						onChange={e => onChange({ homeLon: e.target.value })}
					/>
				</Field>
			</p>
			<SwitchRow
				checked={d.travelAfter}
				onChange={travelAfter => onChange({ travelAfter })}
				label='Compute automatically after every fetch'
			/>
			<p className='flex flex-wrap items-center gap-2'>
				<Button type='button' variant='outline' size='sm' disabled={travel.isPending} onClick={start}>
					{travel.isPending ? <Loader2 className='animate-spin' /> : <Car />} Compute commute now
				</Button>
				<small className='text-xs text-muted-foreground'>
					Save changes to the starting place first. Place names from the offers are sent to the public
					OpenStreetMap services (Nominatim, OSRM); results are stored in the database, so each town is looked
					up once.
				</small>
			</p>
		</Section>
	);
}
