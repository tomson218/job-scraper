// TanStack Query keys for the market view.
export const marketKeys = {
	all: ['market'] as const,
	skills: (params: string) => [...marketKeys.all, 'skills', params] as const,
};
