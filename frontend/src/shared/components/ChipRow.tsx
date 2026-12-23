import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/shared/components/ui/button';
import { useNarrowScreen } from '@/shared/hooks/useNarrowScreen';
import { useRowClamp } from '@/shared/hooks/useRowClamp';
import { cn } from '@/shared/lib/utils';
import { t } from '@/shared/translations/translate';

/**
 * A row of chips / controls that wraps instead of running off the screen. On a narrow screen a long row shows its
 * first two lines and a "+N more" button; from md up it is an ordinary wrapping row (`rowClassName` can change that,
 * e.g. `md:contents` to flow into the parent).
 */
export function ChipRow({
	children,
	className,
	rowClassName,
	lines = 2,
}: {
	children: ReactNode;
	className?: string;
	rowClassName?: string;
	lines?: number;
}) {
	const row = useRef<HTMLSpanElement>(null);
	const [isOpen, setOpen] = useState<boolean>(false);
	const isNarrow = useNarrowScreen();
	const hiddenCount = useRowClamp(row, { lines, open: isOpen, enabled: isNarrow });
	const canToggle = hiddenCount > 0;
	const toggleLabel = isOpen ? t('Show less') : t('+{count} more', { count: hiddenCount });

	return (
		<span className={cn('grid min-w-0 justify-items-start gap-1', className)}>
			<span ref={row} className={cn('chip-row', rowClassName)}>
				{children}
			</span>
			{canToggle && (
				<Button
					variant='link'
					size='sm'
					className='h-6 px-0 text-xs'
					aria-expanded={isOpen}
					onClick={() => setOpen(!isOpen)}>
					{toggleLabel}
				</Button>
			)}
		</span>
	);
}
