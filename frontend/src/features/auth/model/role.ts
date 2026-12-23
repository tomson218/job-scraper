import type { User } from '@/features/auth/types/user';

/** The account may change the shared offers (the server checks it again – this only hides what would be refused). */
export const isAdmin = (user: User | null | undefined): boolean => user?.role === 'admin';
