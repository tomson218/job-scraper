import { Input } from '@/shared/components/ui/input';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';
import { t } from '@/shared/translations/translate';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Follow-up reminder and the "still online" check. */
export function ChecksSection({ draft: d, onChange: set }: Props) {
	return (
		<>
			<Section title={t('Follow-up after applying')}>
				<Field label={t('Remind after (days without a reply)')}>
					<Input
						type='number'
						min={1}
						max={365}
						className='w-24'
						value={d.followupDays}
						onChange={e => set({ followupDays: +e.target.value })}
					/>
				</Field>
			</Section>

			<Section title={t('Offer liveness')}>
				<fieldset className='field-row gap-6'>
					<SwitchRow
						checked={d.aliveAfter}
						onChange={aliveAfter => set({ aliveAfter })}
						label={t('Check automatically after every fetch')}
					/>
					<Field label={t('Check again after (hours)')}>
						<Input
							type='number'
							min={1}
							max={720}
							className='w-24'
							value={d.aliveHours}
							onChange={e => set({ aliveHours: +e.target.value })}
						/>
					</Field>
				</fieldset>
			</Section>
		</>
	);
}
