import { Link, useLocation } from 'react-router';
import { useRegister } from '@/features/auth/api/mutations/useRegister';
import { AuthForm } from '@/features/auth/components/AuthForm';
import { MIN_PASSWORD_LENGTH, registrationError } from '@/features/auth/model/validation';
import { t } from '@/shared/translations/translate';

/** The /register view. A new account is logged in straight away. */
export function RegisterPage() {
	const register = useRegister();
	const { state } = useLocation();

	const footer = (
		<>
			{t('Already have an account?')}{' '}
			<Link to='/login' state={state} className='text-primary underline-offset-4 hover:underline'>
				{t('Log in')}
			</Link>
		</>
	);

	return (
		<AuthForm
			title={t('Create an account')}
			description={t('Use your e-mail and a password of at least {count} characters.', {
				count: MIN_PASSWORD_LENGTH,
			})}
			submitLabel={t('Create account')}
			isNewAccount
			validate={registrationError}
			onSubmit={credentials => register.mutate(credentials)}
			isPending={register.isPending}
			serverError={register.error?.message}
			footer={footer}
		/>
	);
}
