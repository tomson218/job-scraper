import { Link } from 'react-router';
import { buttonVariants } from '@/shared/components/ui/button';
import { t } from '@/shared/translations/translate';

/** View for an unknown address (React Router, path "*"). */
export function NotFoundPage() {
	return (
		<main className='mx-auto grid max-w-6xl place-items-center gap-3 px-4 py-24 text-center sm:px-7'>
			<h2 className='text-lg font-semibold'>{t('Page not found')}</h2>
			<p className='text-muted-foreground'>{t('The address is wrong or the page has moved.')}</p>
			<Link to='/offers/active' className={buttonVariants()}>
				{t('Go to offers')}
			</Link>
		</main>
	);
}
