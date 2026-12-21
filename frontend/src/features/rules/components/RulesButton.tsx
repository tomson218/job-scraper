import { Loader2, Undo2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { dateTime } from '@/shared/lib/format';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useApplyRules, useUndoRules } from '@/features/rules/api/rules';
import { t } from '@/shared/translations/translate';

/** Above the offer list: "Apply rules" (saved in Settings) and "Undo" for the last application. */
export function RulesButton() {
	const apply = useApplyRules();
	const undo = useUndoRules();
	const last = useMeta().data?.last_rules;

	const doUndo = () =>
		undo.mutate(undefined, {
			onSuccess: r =>
				toast.success(
					t('Undid {count} change|Undid {count} changes', { count: r.reverted }) +
						(r.skipped ? t(' ({count} you changed by hand – left as they are)', { count: r.skipped }) : ''),
				),
			onError: e => toast.error(e.message),
		});
	const doApply = () =>
		apply.mutate(undefined, {
			onSuccess: r =>
				r.total
					? toast.success(t('Rules changed {count} offer|Rules changed {count} offers', { count: r.total }), {
							action: { label: t('Undo'), onClick: doUndo },
						})
					: toast(t('Rules: nothing to change')),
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
					title={t('Applies the rules and blacklists from Settings to new offers you have not touched yet')}>
					{apply.isPending ? <Loader2 className='animate-spin' /> : <Wand2 />} {t('Apply rules')}
				</Button>
			</li>
			{last && (
				<li>
					<Button
						variant='ghost'
						size='sm'
						disabled={undo.isPending}
						onClick={doUndo}
						title={t('Last time: {when} – {count} offer|Last time: {when} – {count} offers', {
							when: dateTime(last.ts),
							count: last.count,
						})}>
						<Undo2 /> {t('Undo rules')}
					</Button>
				</li>
			)}
		</>
	);
}
