import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { t } from '@/shared/translations/translate';

interface Edges {
	left: boolean;
	right: boolean;
}

const EDGE = 2; // px of rounding when the strip is scrolled to an end
const hasMoreLeft = (el: HTMLElement) => el.scrollLeft > EDGE;
const hasMoreRight = (el: HTMLElement) => el.scrollLeft + el.clientWidth < el.scrollWidth - EDGE;

/** Scrolls the strip so the current link (aria-current="page") is in the middle. */
function centreCurrent(strip: HTMLElement) {
	const current = strip.querySelector<HTMLElement>('[aria-current="page"]');
	if (!current) return;
	strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
}

/**
 * A list that does not fit the width (the offer tabs): one line scrolled sideways, with arrow buttons on the side
 * that has more – so it is visible that the list goes on. The current link is scrolled into view.
 */
export function ScrollStrip({ children, className }: { children: ReactNode; className?: string }) {
	const strip = useRef<HTMLUListElement>(null);
	const [edges, setEdges] = useState<Edges>({ left: false, right: false });
	const { pathname } = useLocation();

	useLayoutEffect(() => {
		const el = strip.current;
		if (!el) return;
		const update = () => setEdges({ left: hasMoreLeft(el), right: hasMoreRight(el) });
		// the tabs get wider when their counts arrive – centre the current one again then
		const recentre = () => {
			centreCurrent(el);
			update();
		};
		recentre();
		const observer = new ResizeObserver(recentre);
		observer.observe(el);
		Array.from(el.children).forEach(item => observer.observe(item));
		el.addEventListener('scroll', update, { passive: true });
		return () => {
			observer.disconnect();
			el.removeEventListener('scroll', update);
		};
	}, [pathname]);

	const scrollBy = (direction: 1 | -1) =>
		strip.current?.scrollBy({ left: direction * strip.current.clientWidth * 0.7, behavior: 'smooth' });

	return (
		<span className={cn('relative flex min-w-0 items-center', className)}>
			<ul ref={strip} className='scroll-strip' data-more-left={edges.left} data-more-right={edges.right}>
				{children}
			</ul>
			{edges.left && (
				<Button
					variant='ghost'
					size='icon-sm'
					className='absolute left-0 bg-background/90 backdrop-blur'
					aria-label={t('Scroll left')}
					onClick={() => scrollBy(-1)}>
					<ChevronLeft />
				</Button>
			)}
			{edges.right && (
				<Button
					variant='ghost'
					size='icon-sm'
					className='absolute right-0 bg-background/90 backdrop-blur'
					aria-label={t('Scroll right')}
					onClick={() => scrollBy(1)}>
					<ChevronRight />
				</Button>
			)}
		</span>
	);
}
