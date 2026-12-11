// POST /api/rules/block-company – blacklists a company and hides its untouched offers.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { BlockCompanyResult } from '@/features/rules/types/blockCompany';
import { configKeys } from '@/features/settings/api/keys';
import { http } from '@/shared/lib/http/client';

export const blockCompany = async (company: string) => {
	const response = await http.post<BlockCompanyResult>('/rules/block-company', { company });
	return response.data;
};

export function useBlockCompany() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: blockCompany,
		onSuccess: () => Promise.all([invalidateOfferData(qc), qc.invalidateQueries({ queryKey: configKeys.all })]),
	});
}
