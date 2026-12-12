// PUT /api/config { daily_goal } – then the pace report is asked again (the goal and target change).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { applicationKeys } from '@/features/applications/api/keys';
import { saveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { configKeys } from '@/features/settings/api/keys';

export function useSaveDailyGoal() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (goal: number) => saveConfig({ daily_goal: goal }),
		onSuccess: cfg => {
			qc.setQueryData(configKeys.all, cfg);
			return qc.invalidateQueries({ queryKey: applicationKeys.all });
		},
	});
}
