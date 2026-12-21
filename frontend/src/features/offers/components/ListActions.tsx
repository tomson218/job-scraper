import { useId, useState } from 'react';
import { CheckCheck, Download, Ellipsis } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { exportCsvUrl, exportXlsxUrl } from '@/features/offers/api/links';
import { useMarkSeen } from '@/features/offers/api/mutations/useMarkSeen';
import { CheckExpiredButton } from '@/features/offers/components/CheckExpiredButton';
import { CheckShownButton } from '@/features/offers/components/CheckShownButton';
import { RulesButton } from '@/features/rules/components/RulesButton';
import type { Filters } from '@/features/offers/types/filters';
import { t } from '@/shared/translations/translate';

/**
 * Actions on the whole list: rules, checks, "mark all as seen", export. From md up they sit next to the tabs; on a
 * phone they hide behind one "List actions" button, so the first screen shows offers instead of six buttons.
 */
export function ListActions({ filters }: { filters: Filters }) {
	const seen = useMarkSeen();
	const [isOpen, setOpen] = useState(false);
	const menuId = useId();
	const markSeen = () => seen.mutate(undefined, { onSuccess: () => toast.success(t('Everything marked as seen')) });

	return (
		<section
			className='grid w-full min-w-0 justify-items-start gap-2 pb-1.5 md:w-auto'
			aria-label={t('List actions')}>
			<Button
				variant='outline'
				size='sm'
				className='md:hidden'
				aria-expanded={isOpen}
				aria-controls={menuId}
				onClick={() => setOpen(!isOpen)}>
				<Ellipsis /> {t('List actions')}
			</Button>
			<menu id={menuId} className={cn('cluster min-w-0', !isOpen && 'max-md:hidden')}>
				<RulesButton />
				<li>
					<CheckShownButton filters={filters} />
				</li>
				<li>
					<CheckExpiredButton />
				</li>
				<li>
					<Button
						variant='outline'
						size='sm'
						disabled={seen.isPending}
						title={t('Everything you see now stops being marked as new')}
						onClick={markSeen}>
						<CheckCheck /> {t('Mark all as seen')}
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' asChild>
						<a href={exportXlsxUrl(filters)} title={t('Download the filtered list (all pages) as .xlsx')}>
							<Download /> Excel
						</a>
					</Button>
				</li>
				<li>
					<Button variant='outline' size='sm' asChild>
						<a href={exportCsvUrl(filters)} title={t('Download the filtered list (all pages) as .csv')}>
							<Download /> CSV
						</a>
					</Button>
				</li>
			</menu>
		</section>
	);
}
