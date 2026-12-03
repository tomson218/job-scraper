// GET /api/market/skills – the skill gap report for the filters (previous result stays while loading).
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { marketKeys } from '@/features/market/api/keys';
import { toSkillGapParams } from '@/features/market/model/params';
import type { SkillGapFilters, SkillGaps } from '@/features/market/types/skillGaps';
import { http } from '@/shared/lib/http/client';

export function fetchSkillGaps(params: URLSearchParams, signal?: AbortSignal): Promise<SkillGaps> {
	return http.get<SkillGaps>('/market/skills', { params, signal }).then(r => r.data);
}

export function skillGapsQueryOptions(filters: SkillGapFilters) {
	const params = toSkillGapParams(filters);
	return queryOptions({
		queryKey: marketKeys.skills(params.toString()),
		queryFn: ({ signal }) => fetchSkillGaps(params, signal),
	});
}

export const useSkillGaps = (filters: SkillGapFilters) =>
	useQuery({ ...skillGapsQueryOptions(filters), placeholderData: keepPreviousData });
