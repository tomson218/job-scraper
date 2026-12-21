export const googleKeys = {
	all: ['google'] as const,
	status: () => [...googleKeys.all, 'status'] as const,
	interviews: () => [...googleKeys.all, 'interviews'] as const,
};
