// GET /api/offers?status=fresh&limit=1 – the number of offers in the "Nowe" tab (from the `total` field).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';
import { fetchOffers } from '@/features/offers/api/queries/useOffers';

export const freshCountQueryOptions = () =>
	queryOptions({
		queryKey: offerKeys.freshCount(),
		queryFn: ({ signal }) => fetchOffers(new URLSearchParams({ status: 'fresh', limit: '1' }), signal),
		select: page => page.total,
	});

export const useFreshCount = () => useQuery(freshCountQueryOptions());
