// After logging in the account's language wins over the one kept in the browser – once per visit, so a language
// chosen a moment ago is never switched back by a config response that is still on its way.
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { configQueryOptions } from '@/features/settings/api/queries/useConfig';
import { isLanguage, setLanguage } from '@/shared/translations/language';

export function useAccountLanguage() {
	const { data: language, isPending } = useQuery({ ...configQueryOptions(), select: cfg => cfg.ui_language });
	const isApplied = useRef(false);

	useEffect(() => {
		if (isApplied.current || isPending) return;
		isApplied.current = true;
		if (isLanguage(language)) setLanguage(language);
	}, [language, isPending]);
}
