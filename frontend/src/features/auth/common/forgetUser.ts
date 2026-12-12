// After logging out or when the session has ended: no user, and nothing cached from their requests.
import type { Query, QueryClient } from '@tanstack/react-query';
import { authKeys } from '@/features/auth/api/keys';

const isAuthQuery = (q: Query) => q.queryKey[0] === authKeys.all[0];

export function forgetUser(qc: QueryClient): void {
	qc.removeQueries({ predicate: q => !isAuthQuery(q) });
	qc.setQueryData(authKeys.me, null);
}
