import { Link, useLocation } from 'react-router';
import { useLogin } from '@/features/auth/api/mutations/useLogin';
import { AuthForm } from '@/features/auth/components/AuthForm';

const noCheck = () => null;

/** The /login view. After logging in, AuthLayout sends the user back to the page they wanted. */
export function LoginPage() {
	const login = useLogin();
	const { state } = useLocation();

	const footer = (
		<>
			No account yet?{' '}
			<Link to='/register' state={state} className='text-primary underline-offset-4 hover:underline'>
				Create one
			</Link>
		</>
	);

	return (
		<AuthForm
			title='Log in'
			description='Log in to see your job offers.'
			submitLabel='Log in'
			isNewAccount={false}
			validate={noCheck}
			onSubmit={credentials => login.mutate(credentials)}
			isPending={login.isPending}
			serverError={login.error?.message}
			footer={footer}
		/>
	);
}
