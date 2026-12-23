import { Link, useLocation } from 'react-router';
import { useLogin } from '@/features/auth/api/mutations/useLogin';
import { AuthForm } from '@/features/auth/components/AuthForm';
import { t } from '@/shared/translations/translate';

const noCheck = () => null;

/** The /login view. After logging in, AuthLayout sends the user back to the page they wanted. */
export function LoginPage() {
	const login = useLogin();
	const { state } = useLocation();

	const footer = (
		<>
			{t('No account yet?')}{' '}
			<Link to='/register' state={state} className='text-primary underline-offset-4 hover:underline'>
				{t('Create one')}
			</Link>
		</>
	);

	return (
		<AuthForm
			title={t('Log in')}
			description={t('Log in to see your job offers.')}
			submitLabel={t('Log in')}
			isNewAccount={false}
			validate={noCheck}
			onSubmit={credentials => login.mutate(credentials)}
			isPending={login.isPending}
			serverError={login.error?.message}
			footer={footer}
		/>
	);
}
