import { Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import type { Filters } from '@/features/offers/types/filters';
import { t } from '@/shared/translations/translate';

/**
 * "Check this tab": the online check for the offers of this tab and filters (e.g. the Remote tab checks only remote offers),
 * all pages, at most MAX_ALIVE_UIDS. Expired ones are marked dead and drop out with "Hide expired". Admins only.
 */
export function CheckShownButton({ filters }: { filters: Filters }) {
	const fetchUids = useFetchMatchingUids();
	const alive = useStartAlive();
	const [loading, setLoading] = useState(false);
	const busy = loading || alive.isPending;
	const admin = useIsAdmin();

	async function handleClick() {
		setLoading(true);
		try {
			const { uids } = await fetchUids(filters);
			if (!uids.length) return void toast(t('No offers to check here'));
			const result = await alive.mutateAsync(uids);
			if (!result.started) return void toast.warning(t('Another task is running – try again in a moment'));
			toast(
				t('Checking {count} offer of this tab…|Checking {count} offers of this tab…', {
					count: Math.min(uids.length, MAX_ALIVE_UIDS),
				}),
			);
		} catch (e) {
			toast.error(t('Could not start the check: {message}', { message: (e as Error).message }));
		} finally {
			setLoading(false);
		}
	}

	if (!admin) return null;

	return (
		<Button
			variant='outline'
			size='sm'
			disabled={busy}
			title={t('Checks whether the offers of this tab and filters (all pages) are still online')}
			onClick={handleClick}>
			{busy ? <Loader2 className='animate-spin' /> : <RefreshCw />} {t('Check this tab')}
		</Button>
	);
}
