import { Car, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useStartTravel } from '@/features/jobs/api/mutations/useStartTravel';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';
import { t } from '@/shared/translations/translate';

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
					? toast(t('Computing the commute. Progress shows at the top of the page'))
					: toast.warning(t('Another task is running. Try again in a moment')),
			onError: e => toast.error(e.message),
		});

	return (
		<Section title={t('Commute')} hint={t('distance and driving time from home to the workplace (OpenStreetMap)')}>
			<fieldset className='field-row'>
				<Field label={t('From (town or address)')} className='w-64'>
					<Input value={d.homeName} onChange={e => onChange({ homeName: e.target.value })} />
				</Field>
				<Field label={t('Latitude (optional)')} hint={t('empty = search by name')}>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder={t('e.g. 50.64')}
						value={d.homeLat}
						onChange={e => onChange({ homeLat: e.target.value })}
					/>
				</Field>
				<Field label={t('Longitude (optional)')}>
					<Input
						inputMode='decimal'
						className='w-36'
						placeholder={t('e.g. 20.30')}
						value={d.homeLon}
						onChange={e => onChange({ homeLon: e.target.value })}
					/>
				</Field>
			</fieldset>
			<SwitchRow
				checked={d.travelAfter}
				onChange={travelAfter => onChange({ travelAfter })}
				label={t('Compute automatically after every fetch')}
			/>
			<p className='cluster'>
				<Button type='button' variant='outline' size='sm' disabled={travel.isPending} onClick={start}>
					{travel.isPending ? <Loader2 className='animate-spin' /> : <Car />} {t('Compute commute now')}
				</Button>
				<small className='text-hint'>
					{t(
						'Save changes to the starting place first. Place names from the offers are sent to the public OpenStreetMap services (Nominatim, OSRM); results are stored in the database, so each town is looked up once.',
					)}
				</small>
			</p>
		</Section>
	);
}
