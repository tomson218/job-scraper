// Checks done in the browser before the form is sent (the server checks the same again).
import type { AuthFormValues } from '@/features/auth/types/authForm';

export const MIN_PASSWORD_LENGTH = 8;

const isLongEnough = (password: string) => password.length >= MIN_PASSWORD_LENGTH;
const isRepeated = (v: AuthFormValues) => v.password === v.repeatPassword;

/** Error message for the register form, or null when it can be sent. */
export function registrationError(values: AuthFormValues): string | null {
	if (!isLongEnough(values.password)) return `The password must have at least ${MIN_PASSWORD_LENGTH} characters`;
	if (!isRepeated(values)) return 'The passwords do not match';
	return null;
}
