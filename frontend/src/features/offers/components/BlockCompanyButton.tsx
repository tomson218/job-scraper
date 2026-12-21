import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useConfirm } from '@/shared/components/Confirm';
import { useBlockCompany } from '@/features/rules/api/mutations/useBlockCompany';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const EXPLANATION: TextKey =
	'The company goes to your blacklist (Settings). Its new offers that you have not touched move to Hidden, also after every fetch. Companies whose name contains these words are matched too.';

/** "Block company" on an offer – asks first. */
export function BlockCompanyButton({ company }: { company: string }) {
	const confirm = useConfirm();
	const block = useBlockCompany();

	const run = async () => {
		if (!(await confirm(t('Block "{company}"?', { company }), t(EXPLANATION)))) return;
		block.mutate(company, {
			onSuccess: r =>
				toast.success(
					t('"{company}" blocked – {count} offer hidden|"{company}" blocked – {count} offers hidden', {
						company: r.company,
						count: r.total,
					}),
				),
			onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
		});
	};

	return (
		<Button
			variant='link'
			size='sm'
			className='h-auto p-0 text-xs text-muted-foreground'
			disabled={block.isPending}
			onClick={run}>
			<Ban className='size-3' /> {t('block company')}
		</Button>
	);
}
