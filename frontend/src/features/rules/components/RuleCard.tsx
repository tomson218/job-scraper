import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/lib/utils';
import { label as tl, t } from '@/shared/translations/translate';
import type { Meta } from '@/features/meta/types/meta';
import type { Rule, RuleWhen } from '@/features/settings/types/config';
import { ACTIONS, actionByKey, actionKey } from '@/features/rules/lib/ruleCard';
import { describeWhen } from '@/features/rules/lib/ruleSummary';
import { RuleConditions } from '@/features/rules/components/RuleConditions';

interface Props {
	rule: Rule;
	/** rule number on the list (from 1) */
	position: number;
	meta: Meta;
	isFirst: boolean;
	isLast: boolean;
	onChange: (rule: Rule) => void;
	onRemove: () => void;
	onMove: (d: -1 | 1) => void;
	/** the conditions are shown at first (a new rule); otherwise only the summary until "Conditions" is clicked */
	defaultOpen?: boolean;
}

/** One rule: name, action, conditions (locations OR-ed, the rest AND-ed) – folded into a one-line summary. */
export function RuleCard({
	rule: r,
	position,
	meta,
	isFirst,
	isLast,
	onChange,
	onRemove,
	onMove,
	defaultOpen = true,
}: Props) {
	const [open, setOpen] = useState(defaultOpen);
	const conditionsId = useId();
	const summary = describeWhen(r.when, meta);
	const w = r.when;
	const setWhen = (patch: Partial<RuleWhen>) => onChange({ ...r, when: { ...w, ...patch } });

	return (
		<li className={cn('grid gap-3 rounded-xl border bg-card p-3.5', !r.enabled && 'opacity-60')}>
			<header className='cluster'>
				<span className='w-6 text-sm font-semibold text-muted-foreground tabular-nums'>{position}.</span>
				<Switch
					checked={r.enabled}
					onCheckedChange={enabled => onChange({ ...r, enabled })}
					aria-label={t('Rule enabled')}
				/>
				<Input
					className='h-8 min-w-60 flex-1'
					value={r.name}
					aria-label={t('Rule name')}
					onChange={e => onChange({ ...r, name: e.target.value })}
				/>
				<Select value={actionKey(r.action)} onValueChange={v => onChange({ ...r, action: actionByKey(v) })}>
					<SelectTrigger size='sm' aria-label={t('Action')} className='w-44'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{ACTIONS.map(([k, label]) => (
							<SelectItem key={k} value={k}>
								→ {tl(label)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					disabled={isFirst}
					onClick={() => onMove(-1)}
					aria-label={t('Move up')}>
					<ArrowUp />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					disabled={isLast}
					onClick={() => onMove(1)}
					aria-label={t('Move down')}>
					<ArrowDown />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					onClick={onRemove}
					aria-label={t('Delete rule')}
					className='text-destructive'>
					<Trash2 />
				</Button>
			</header>

			<p className='flex items-start gap-2 pl-8 text-sm'>
				<Button
					type='button'
					variant='ghost'
					size='sm'
					className='-my-1 h-7 shrink-0 px-2'
					aria-expanded={open}
					aria-controls={conditionsId}
					onClick={() => setOpen(o => !o)}>
					<ChevronDown className={cn('transition-transform', !open && '-rotate-90')} /> {t('Conditions')}
				</Button>
				<span className='text-muted-foreground'>
					{summary.length ? summary.join(' · ') : t('every new offer')}
				</span>
			</p>

			<div id={conditionsId} hidden={!open} className='grid gap-3 border-t pt-3'>
				<RuleConditions when={w} meta={meta} onChange={setWhen} />
			</div>
		</li>
	);
}
