import { Loader2, Undo2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { dateTime } from '@/shared/lib/format';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useApplyRules, useUndoRules } from '@/features/rules/api/rules';

/** Above the offer list: "Zastosuj reguły" (saved in Settings) and "Cofnij" for the last application. */
export function RulesButton() {
	const apply = useApplyRules();
	const undo = useUndoRules();
	const last = useMeta().data?.last_rules;

	const doUndo = () =>
		undo.mutate(undefined, {
			onSuccess: r =>
				toast.success(
					`Cofnięto ${r.reverted} zmian` + (r.skipped ? ` (${r.skipped} zmieniłeś ręcznie – bez zmian)` : ''),
				),
			onError: e => toast.error(e.message),
		});
	const doApply = () =>
		apply.mutate(undefined, {
			onSuccess: r =>
				r.total
					? toast.success(`Reguły zmieniły ${r.total} ofert`, {
							action: { label: 'Cofnij', onClick: doUndo },
						})
					: toast('Reguły: nic do zmiany'),
			onError: e => toast.error(e.message),
		});

	return (
		<>
			<li>
				<Button
					variant='outline'
					size='sm'
					disabled={apply.isPending}
					onClick={doApply}
					title='Stosuje reguły i czarne listy z Ustawień do nowych ofert, których jeszcze nie ruszałeś'>
					{apply.isPending ? <Loader2 className='animate-spin' /> : <Wand2 />} Zastosuj reguły
				</Button>
			</li>
			{last && (
				<li>
					<Button
						variant='ghost'
						size='sm'
						disabled={undo.isPending}
						onClick={doUndo}
						title={`Ostatnio: ${dateTime(last.ts)} – ${last.count} ofert`}>
						<Undo2 /> Cofnij reguły
					</Button>
				</li>
			)}
		</>
	);
}
