import { useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { CheckField } from '@/shared/components/CheckField';
import { PageHeader, PageState } from '@/shared/components/Page';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Meta } from '@/features/meta/types/meta';
import { lines } from '@/shared/lib/format';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { toConfigUpdate, toDraft } from '@/features/settings/model/draft';
import type { Config, SourceConfig } from '@/features/settings/types/config';
import type { Draft } from '@/features/settings/types/draft';
import { Section, SwitchRow } from '@/shared/components/FormParts';
import { RulesEditor } from '@/features/rules/components/RulesEditor';
import { NotifySection } from '@/features/settings/components/NotifySection';
import { GoogleSection } from '@/features/google/components/GoogleSection';
import { TravelSection } from '@/features/settings/components/TravelSection';
import type { RulesPreviewBody } from '@/features/rules/types/rules';

import { SearchSection } from '@/features/settings/components/SearchSection';
import { BlacklistSection } from '@/features/settings/components/BlacklistSection';
import { ChecksSection } from '@/features/settings/components/ChecksSection';
import { SourcesSection } from '@/features/settings/components/SourcesSection';
import { RunsSection } from '@/features/settings/components/RunsSection';
import { AccountSection } from '@/features/auth/components/AccountSection';
import { t } from '@/shared/translations/translate';

/** The /settings view – phrases, job boards, regions, liveness, scrape history, account (CV profiles: /cv). */
export function SettingsPage() {
	const cfg = useConfig();
	const meta = useMeta();
	return (
		<main className='page'>
			<PageHeader
				title={t('Settings')}
				description={t(
					'Saved to your account in the local database. Search phrases, job boards and fetching are shared by all accounts.',
				)}
			/>
			{cfg.data && meta.data ? (
				// no data-dependent `key`: after saving the form does NOT remount – otherwise mutate()'s onSuccess
				// (the "Zapisano" notification) would be lost; "Cofnij zmiany" goes back to the last saved data
				<SettingsForm initial={cfg.data} meta={meta.data} />
			) : (
				<PageState error={cfg.error ?? meta.error} />
			)}
		</main>
	);
}

function SettingsForm({ initial, meta }: { initial: Config; meta: Meta }) {
	const save = useSaveConfig();
	const [d, setD] = useState<Draft>(() => toDraft(initial));
	const set = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch }));
	const setSource = (key: keyof Config['sources'], patch: Partial<SourceConfig>) =>
		setD(x => ({ ...x, sources: { ...x.sources, [key]: { ...x.sources[key], ...patch } } }));
	const previewBody: RulesPreviewBody = {
		blacklist: { titles: lines(d.blTitles), companies: lines(d.blCompanies), phrases: lines(d.blPhrases) },
		my_voivodeships: d.myVoi,
	};

	const submit = () =>
		save.mutate(toConfigUpdate(d), {
			onSuccess: () => toast.success(t('Settings saved')),
			onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
		});

	return (
		<form
			className='stack-lg'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<SearchSection draft={d} onChange={set} meta={meta} />

			<Section title={t('My regions')} hint={t('the "my regions" shortcut in the region filter')}>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-2'
					aria-label={t('My regions')}>
					{meta.voivodeships.map(([k, label]) => (
						<CheckField
							key={k}
							label={label}
							checked={d.myVoi.includes(k)}
							onChange={on => set({ myVoi: on ? [...d.myVoi, k] : d.myVoi.filter(x => x !== k) })}
						/>
					))}
				</fieldset>
			</Section>

			<Section
				title={t('Automatic rules')}
				hint={t('they sort new offers; the first matching rule wins, blacklists run before them')}>
				<SwitchRow
					checked={d.rulesAuto}
					onChange={rulesAuto => set({ rulesAuto })}
					label={t('Apply automatically after every fetch (after the "still online" check)')}
				/>
				<p className='text-hint'>
					{t(
						'Rules only touch offers with the status "new", not starred and not changed by a rule before – they never overwrite your own changes. Undo the last run with "Undo rules" above the offer list.',
					)}
				</p>
				<RulesEditor rules={d.rules} onChange={rules => set({ rules })} meta={meta} previewBody={previewBody} />
			</Section>

			<BlacklistSection draft={d} onChange={set} />

			<TravelSection draft={d} onChange={set} />

			<NotifySection draft={d} onChange={set} />

			<GoogleSection settings={d.google} onChange={google => set({ google })} />

			<ChecksSection draft={d} onChange={set} />

			<SourcesSection draft={d} setSource={setSource} />

			<RunsSection meta={meta} />

			<AccountSection />

			<footer className='sticky-bar'>
				<Button type='button' variant='outline' onClick={() => setD(toDraft(initial))}>
					<RotateCcw /> {t('Undo changes')}
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} {t('Save')}
				</Button>
			</footer>
		</form>
	);
}
