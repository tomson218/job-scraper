import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { isAdmin } from '@/features/auth/model/role';

/** The logged-in account is an admin – false while it is still loading, so admin buttons never flash for users. */
export const useIsAdmin = (): boolean => isAdmin(useCurrentUser().data);
