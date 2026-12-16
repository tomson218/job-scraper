// GET /api/cv/roles – job titles offered as checkboxes (the search phrases + the titles already in the profiles).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { cvKeys } from '@/features/cv/api/keys';
import type { CvRoleOptions } from '@/features/cv/types/cvRoles';
import { http } from '@/shared/lib/http/client';

export async function fetchCvRoles(signal?: AbortSignal): Promise<CvRoleOptions> {
	const response = await http.get<CvRoleOptions>('/cv/roles', { signal });
	return response.data;
}

export const cvRolesQueryOptions = () =>
	queryOptions({ queryKey: cvKeys.roles(), queryFn: ({ signal }) => fetchCvRoles(signal) });

export const useCvRoles = () => useQuery(cvRolesQueryOptions());
