import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { t } from '@/shared/translations/translate';

const isSingle = (issues: string[]) => issues.length === 1;

/** The one issue itself, or "breaks N requirements". */
const describeIssues = (issues: string[]) =>
	isSingle(issues)
		? issues[0]
		: t('breaks {count} requirement|breaks {count} requirements', { count: issues.length });

/** "Requirements" the offer clearly breaks (e.g. salary below my minimum) – a warning only, the offer is not rejected. */
export function RequirementsBadge({ issues }: { issues: string[] }) {
	const label = describeIssues(issues);
	const details = `${t('Breaks your requirements:')}\n• ${issues.join('\n• ')}`;
	return (
		<Badge
			variant='outline'
			className='h-5 rounded-md border-warn px-1.5 text-[11.5px] font-normal text-warn'
			title={details}>
			<TriangleAlert /> {label}
		</Badge>
	);
}
