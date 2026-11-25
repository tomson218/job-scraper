import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';

const isSingle = (issues: string[]) => issues.length === 1;

/** "Wymagania" the offer clearly breaks (e.g. salary below my minimum) – a warning only, the offer is not rejected. */
export function RequirementsBadge({ issues }: { issues: string[] }) {
	const label = isSingle(issues) ? issues[0] : `nie spełnia ${issues.length} wymagań`;
	const details = `Nie spełnia Twoich wymagań:\n• ${issues.join('\n• ')}`;
	return (
		<Badge
			variant='outline'
			className='h-5 rounded-md border-warn px-1.5 text-[11.5px] font-normal text-warn'
			title={details}>
			<TriangleAlert /> {label}
		</Badge>
	);
}
