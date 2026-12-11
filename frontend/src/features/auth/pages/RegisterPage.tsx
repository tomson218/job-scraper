import { Link, useLocation } from 'react-router';
import { useRegister } from '@/features/auth/api/mutations/useRegister';
import { AuthForm } from '@/features/auth/components/AuthForm';
import { MIN_PASSWORD_LENGTH, registrationError } from '@/features/auth/model/validation';

/** The /register view. A new account is logged in straight away. */
export function RegisterPage() {
	const register = useRegister();
	const { state } = useLocation();

	const footer = (
		<>
			Already have an account?{' '}
			<Link to='/login' state={state} className='text-primary underline-offset-4 hover:underline'>
				Log in
			</Link>
		</>
	);

	return (
		<AuthForm
			title='Create an account'
			description={`Use your e-mail and a password of at least ${MIN_PASSWORD_LENGTH} characters.`}
			submitLabel='Create account'
			isNewAccount
			validate={registrationError}
			onSubmit={credentials => register.mutate(credentials)}
			isPending={register.isPending}
			serverError={register.error?.message}
			footer={footer}
		/>
	);
}
