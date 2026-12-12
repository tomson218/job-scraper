import type { Credentials } from '@/features/auth/types/credentials';

/** What the login / register form holds; `repeatPassword` is used only when registering. */
export interface AuthFormValues extends Credentials {
	repeatPassword: string;
}
