// PUT /api/config – saves settings (only the given fields; e.g. the CV page sends only cv_profiles).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cvKeys } from '@/features/cv/api/keys';
import { invalidateOfferData } from '@/features/offers/api/keys';
import { configKeys } from '@/features/settings/api/keys';
import type { Config, ConfigUpdate } from '@/features/settings/types/config';
import { http } from '@/shared/lib/http/client';

export async function saveConfig(update: ConfigUpdate): Promise<Config> {
	const response = await http.put<Config>('/config', update);
	return response.data;
}

export function useSaveConfig() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: saveConfig,
		onSuccess: cfg => {
			qc.setQueryData(configKeys.all, cfg);
			// CV profiles, regions and job boards affect the list and the counters; phrases and profile titles are
			// the job titles offered in the CV profiles
			return Promise.all([invalidateOfferData(qc), qc.invalidateQueries({ queryKey: cvKeys.roles() })]);
		},
	});
}
