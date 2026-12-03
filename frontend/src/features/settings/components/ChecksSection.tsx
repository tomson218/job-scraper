import { Input } from '@/shared/components/ui/input';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Follow-up reminder and the "still online" check. */
export function ChecksSection({ draft: d, onChange: set }: Props) {
	return (
		<>
			<Section title='Follow-up after applying'>
				<Field label='Remind after (days without a reply)'>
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

			<Section title='Offer liveness'>
				<p className='flex flex-wrap items-end gap-6'>
					<SwitchRow
						checked={d.aliveAfter}
						onChange={aliveAfter => set({ aliveAfter })}
						label='Check automatically after every fetch'
					/>
					<Field label='Check again after (hours)'>
						<Input
							type='number'
							min={1}
							max={720}
							className='w-24'
							value={d.aliveHours}
							onChange={e => set({ aliveHours: +e.target.value })}
						/>
					</Field>
				</p>
			</Section>
		</>
	);
}
