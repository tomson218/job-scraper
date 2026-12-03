// POST /api/rules/preview | apply | undo – preview, apply and undo of automatic rules.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { RulesApplyResult, RulesPreview, RulesPreviewBody, RulesUndoResult } from '@/features/rules/types/rules';
import { http } from '@/shared/lib/http/client';

export const previewRules = (body: RulesPreviewBody = {}) =>
	http.post<RulesPreview>('/rules/preview', body).then(r => r.data);
export const applyRules = () => http.post<RulesApplyResult>('/rules/apply', {}).then(r => r.data);
export const undoRules = () => http.post<RulesUndoResult>('/rules/undo', {}).then(r => r.data);

/** On-demand preview (a mutation – saves nothing, but the result depends on the unsaved form). */
export function usePreviewRules() {
	return useMutation({ mutationFn: previewRules });
}

export function useApplyRules() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: applyRules, onSuccess: () => invalidateOfferData(qc) });
}

export function useUndoRules() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: undoRules, onSuccess: () => invalidateOfferData(qc) });
}
