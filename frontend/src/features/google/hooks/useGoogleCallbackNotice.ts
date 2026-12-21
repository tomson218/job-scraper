// After Google's consent screen the backend sends the browser to /settings?google=... – one notice, then a clean address.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { readCallback, withoutCallback } from '@/features/google/lib/callbackResult';
import { t } from '@/shared/translations/translate';

export function useGoogleCallbackNotice() {
	const [search, setSearch] = useSearchParams();
	useEffect(() => {
		const result = readCallback(search);
		if (!result) return;
		if (result.kind === 'connected') toast.success(t('Google connected: {email}', { email: result.email }));
		else toast.error(t('Google not connected: {message}', { message: result.message }));
		setSearch(withoutCallback(search), { replace: true });
	}, [search, setSearch]);
}
