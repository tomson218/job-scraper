import { Loader2, Undo2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { dateTime } from '@/shared/lib/format';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useApplyRules, useUndoRules } from '@/features/rules/api/rules';
import { countOf } from '@/shared/common/countOf';

/** Above the offer list: "Apply rules" (saved in Settings) and "Undo" for the last application. */
export function RulesButton() {
	const apply = useApplyRules();
	const undo = useUndoRules();
	const last = useMeta().data?.last_rules;

	const doUndo = () =>
		undo.mutate(undefined, {
			onSuccess: r =>
				toast.success(
					`Undid ${countOf(r.reverted, 'change')}` +
						(r.skipped ? ` (${r.skipped} you changed by hand – left as they are)` : ''),
				),
			onError: e => toast.error(e.message),
		});
	const doApply = () =>
		apply.mutate(undefined, {
			onSuccess: r =>
				r.total
					? toast.success(`Rules changed ${countOf(r.total, 'offer')}`, {
							action: { label: 'Undo', onClick: doUndo },
						})
					: toast('Rules: nothing to change'),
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
					title='Applies the rules and blacklists from Settings to new offers you have not touched yet'>
					{apply.isPending ? <Loader2 className='animate-spin' /> : <Wand2 />} Apply rules
				</Button>
			</li>
			{last && (
				<li>
					<Button
						variant='ghost'
						size='sm'
						disabled={undo.isPending}
						onClick={doUndo}
						title={`Last time: ${dateTime(last.ts)} – ${countOf(last.count, 'offer')}`}>
						<Undo2 /> Undo rules
					</Button>
				</li>
			)}
		</>
	);
}
