// GET /api/sections – the user's sections with the number of offers in each.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { sectionKeys } from '@/features/sections/api/keys';
import type { Section, SectionList } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function fetchSections(signal?: AbortSignal): Promise<Section[]> {
	const response = await http.get<SectionList>('/sections', { signal });
	return response.data.sections;
}

export const sectionsQueryOptions = () =>
	queryOptions({ queryKey: sectionKeys.all, queryFn: ({ signal }) => fetchSections(signal) });

export const useSections = () => useQuery(sectionsQueryOptions());
