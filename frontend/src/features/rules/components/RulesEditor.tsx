import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import type { Meta } from '@/features/meta/types/meta';
import { RuleCard } from '@/features/rules/components/RuleCard';
import { RulesPreviewPanel } from '@/features/rules/components/RulesPreviewPanel';
import type { RulesPreviewBody } from '@/features/rules/types/rules';
import type { Rule } from '@/features/settings/types/config';
import { t } from '@/shared/translations/translate';

interface Props {
	rules: Rule[];
	onChange: (rules: Rule[]) => void;
	meta: Meta;
	/** unsaved form settings – the preview shows the effect BEFORE saving */
	previewBody: RulesPreviewBody;
}

const newRule = (): Rule => ({
	id: `r${Date.now().toString(36)}`,
	name: t('New rule'),
	enabled: true,
	when: {},
	action: { status: 'interesting' },
});

/** Swaps rule `i` with its neighbour (`d` = -1 up, 1 down) – without mutating the array. */
const swapped = (rules: Rule[], i: number, d: -1 | 1) => rules.with(i, rules[i + d]).with(i + d, rules[i]);

/** Rule list (the first match wins) + preview of the effects. */
export function RulesEditor({ rules, onChange, meta, previewBody }: Props) {
	const replace = (i: number, rule: Rule) => onChange(rules.with(i, rule));
	const remove = (i: number) => onChange(rules.toSpliced(i, 1));
	const move = (i: number, d: -1 | 1) => onChange(swapped(rules, i, d));
	// rules added in this visit start unfolded, the saved ones show their summary
	const [added, setAdded] = useState<Rule['id'][]>([]);
	const add = () => {
		const rule = newRule();
		setAdded(ids => [...ids, rule.id]);
		onChange([...rules, rule]);
	};
	const lastIndex = rules.length - 1;
	const body: RulesPreviewBody = { ...previewBody, rules };

	return (
		<section className='stack-md'>
			{/* rows divided by lines, not cards inside the settings card */}
			<ol className='divide-y border-y'>
				{rules.map((r, i) => (
					<RuleCard
						key={r.id}
						rule={r}
						position={i + 1}
						meta={meta}
						isFirst={i === 0}
						isLast={i === lastIndex}
						onChange={rule => replace(i, rule)}
						onRemove={() => remove(i)}
						onMove={d => move(i, d)}
						defaultOpen={added.includes(r.id)}
					/>
				))}
			</ol>
			<p>
				<Button type='button' variant='outline' size='sm' onClick={add}>
					<Plus /> {t('Add rule')}
				</Button>
			</p>
			<RulesPreviewPanel body={body} />
		</section>
	);
}
