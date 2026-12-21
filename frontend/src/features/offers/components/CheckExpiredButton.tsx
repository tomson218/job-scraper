import { Loader2, SearchCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { t } from '@/shared/translations/translate';

/**
 * "Check expired offers": the online check of every saved offer due for it (POST /api/alive without uids). Gone offers
 * get the EXPIRED label and leave the starred / interesting lists. Admins only – the check writes the shared offers.
 */
export function CheckExpiredButton() {
	const alive = useStartAlive();
	const admin = useIsAdmin();

	async function handleClick() {
		try {
			const result = await alive.mutateAsync(undefined);
			if (!result.started) return void toast.warning(t('Another task is running – try again in a moment'));
			toast(t('Checking which offers have expired…'));
		} catch (e) {
			toast.error(t('Could not start the check: {message}', { message: (e as Error).message }));
		}
	}

	if (!admin) return null;

	return (
		<Button
			variant='outline'
			size='sm'
			disabled={alive.isPending}
			title={t('Checks every saved offer that was not checked recently; gone ones are marked EXPIRED')}
			onClick={handleClick}>
			{alive.isPending ? <Loader2 className='animate-spin' /> : <SearchCheck />} {t('Check expired offers')}
		</Button>
	);
}
