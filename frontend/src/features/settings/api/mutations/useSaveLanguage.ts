// PUT /api/config { ui_language } – switches the panel language at once and keeps it in the account settings.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { configKeys } from '@/features/settings/api/keys';
import { saveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import type { Config } from '@/features/settings/types/config';
import { setLanguage, type Language } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';

export function useSaveLanguage() {
	const qc = useQueryClient();
	// callbacks on the mutation, not on mutate(): switching the language remounts the panel, including the caller
	return useMutation({
		mutationFn: (language: Language) => saveConfig({ ui_language: language }),
		onMutate: (language: Language) => {
			qc.setQueryData<Config>(configKeys.all, cfg => cfg && { ...cfg, ui_language: language });
			setLanguage(language);
		},
		onSuccess: cfg => qc.setQueryData(configKeys.all, cfg),
		onError: e => toast.error(t('Language not saved: {message}', { message: e.message })),
	});
}
