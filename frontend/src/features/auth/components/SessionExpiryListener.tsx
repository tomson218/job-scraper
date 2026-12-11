import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { forgetUser } from '@/features/auth/common/forgetUser';
import { onSessionExpired } from '@/shared/lib/http/sessionEvents';

/** The access token could not be refreshed -> forget the user; ProtectedRoute then sends them to /login. */
export function SessionExpiryListener() {
	const qc = useQueryClient();
	useEffect(() => onSessionExpired(() => forgetUser(qc)), [qc]);
	return null;
}
