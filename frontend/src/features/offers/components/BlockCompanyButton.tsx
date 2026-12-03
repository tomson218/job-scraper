import { Ban } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useConfirm } from '@/shared/components/Confirm';
import { useBlockCompany } from '@/features/rules/api/mutations/useBlockCompany';
import { countOf } from '@/shared/common/countOf';

const EXPLANATION =
	'The company goes to your blacklist (Settings). Its new offers that you have not touched move to Hidden, also ' +
	'after every fetch. Companies whose name contains these words are matched too.';

/** "Block company" on an offer – asks first. */
export function BlockCompanyButton({ company }: { company: string }) {
	const confirm = useConfirm();
	const block = useBlockCompany();

	const run = async () => {
		if (!(await confirm(`Block "${company}"?`, EXPLANATION))) return;
		block.mutate(company, {
			onSuccess: r => toast.success(`"${r.company}" blocked – ${countOf(r.total, 'offer')} hidden`),
			onError: e => toast.error('Not saved: ' + e.message),
		});
	};

	return (
		<Button
			variant='link'
			size='sm'
			className='h-auto p-0 text-xs text-muted-foreground'
			disabled={block.isPending}
			onClick={run}>
			<Ban className='size-3' /> block company
		</Button>
	);
}
