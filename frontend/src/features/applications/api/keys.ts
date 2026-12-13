// TanStack Query keys for the application statistics.
export const applicationKeys = {
	all: ['applications'] as const,
	stats: () => [...applicationKeys.all, 'stats'] as const,
	pace: (period: string) => [...applicationKeys.all, 'pace', period] as const,
};
