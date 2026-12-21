import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Field } from '@/shared/components/FormParts';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import type { AuthFormValues } from '@/features/auth/types/authForm';
import type { Credentials } from '@/features/auth/types/credentials';
import { t } from '@/shared/translations/translate';

const EMPTY: AuthFormValues = { email: '', password: '', repeatPassword: '' };

interface AuthFormProps {
	title: string;
	description: string;
	submitLabel: string;
	/** register: a second password field and the browser's "suggest a strong password" */
	isNewAccount: boolean;
	/** browser-side check before sending; returns an error message or null */
	validate: (values: AuthFormValues) => string | null;
	onSubmit: (credentials: Credentials) => void;
	isPending: boolean;
	serverError?: string;
	footer: ReactNode;
}

/** E-mail + password form shared by the login and register pages. */
export function AuthForm({
	title,
	description,
	submitLabel,
	isNewAccount,
	validate,
	onSubmit,
	isPending,
	serverError,
	footer,
}: AuthFormProps) {
	const [values, setValues] = useState<AuthFormValues>(EMPTY);
	const [localError, setLocalError] = useState<string | null>(null);
	const update = (patch: Partial<AuthFormValues>) => setValues(v => ({ ...v, ...patch }));

	const error = localError ?? serverError;
	const passwordAutoComplete = isNewAccount ? 'new-password' : 'current-password';

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const problem = validate(values);
		setLocalError(problem);
		if (problem) return;
		onSubmit({ email: values.email.trim(), password: values.password });
	};

	return (
		<form className='auth-card' onSubmit={handleSubmit}>
			<hgroup className='stack-xs'>
				<h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
				<p className='text-subtle'>{description}</p>
			</hgroup>
			<fieldset className='stack-md' disabled={isPending}>
				<Field label='E-mail'>
					<Input
						type='email'
						autoComplete='email'
						required
						value={values.email}
						onChange={e => update({ email: e.target.value })}
					/>
				</Field>
				<Field label={t('Password')}>
					<Input
						type='password'
						autoComplete={passwordAutoComplete}
						required
						value={values.password}
						onChange={e => update({ password: e.target.value })}
					/>
				</Field>
				{isNewAccount && (
					<Field label={t('Repeat password')}>
						<Input
							type='password'
							autoComplete='new-password'
							required
							value={values.repeatPassword}
							onChange={e => update({ repeatPassword: e.target.value })}
						/>
					</Field>
				)}
			</fieldset>
			{error && (
				<p role='alert' className='text-sm text-destructive'>
					{error}
				</p>
			)}
			<Button type='submit' size='lg' disabled={isPending}>
				{isPending && <Loader2 className='animate-spin' />} {submitLabel}
			</Button>
			<p className='text-subtle text-center'>{footer}</p>
		</form>
	);
}
