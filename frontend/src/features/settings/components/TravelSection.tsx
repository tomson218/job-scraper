import { Car, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useStartTravel } from '@/features/jobs/api/mutations/useStartTravel';
import { Field, Section, SwitchRow } from '@/features/settings/components/FormParts';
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
					? toast('Liczę dojazd – postęp na górze strony')
					: toast.warning('Trwa już inne zadanie – spróbuj za chwilę'),
			onError: e => toast.error(e.message),
		});

	return (
		<Section title='Dojazd' hint='odległość i czas jazdy samochodem z domu do miejsca pracy (OpenStreetMap)'>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Skąd (miejscowość lub adres)' className='w-64'>
					<Input value={d.homeName} onChange={e => onChange({ homeName: e.target.value })} />
				</Field>
				<Field label='Szerokość geogr. (opcjonalnie)' hint='puste = szukaj po nazwie'>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder='np. 50.64'
						value={d.homeLat}
						onChange={e => onChange({ homeLat: e.target.value })}
					/>
				</Field>
				<Field label='Długość geogr. (opcjonalnie)'>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder='np. 20.30'
						value={d.homeLon}
						onChange={e => onChange({ homeLon: e.target.value })}
					/>
				</Field>
			</p>
			<SwitchRow
				checked={d.travelAfter}
				onChange={travelAfter => onChange({ travelAfter })}
				label='Licz automatycznie po każdym pobraniu'
			/>
			<p className='flex flex-wrap items-center gap-2'>
				<Button type='button' variant='outline' size='sm' disabled={travel.isPending} onClick={start}>
					{travel.isPending ? <Loader2 className='animate-spin' /> : <Car />} Policz dojazd teraz
				</Button>
				<small className='text-xs text-muted-foreground'>
					Najpierw zapisz zmiany miejsca startu. Nazwy miejsc z ofert trafiają do publicznych serwisów
					OpenStreetMap (Nominatim, OSRM); wyniki są zapisywane w bazie, więc każde miasto sprawdzane jest
					raz.
				</small>
			</p>
		</Section>
	);
}
