import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { useSaveDailyGoal } from '@/features/applications/api/mutations/useSaveDailyGoal';
import type { Pace } from '@/features/applications/types/pace';
import { t } from '@/shared/translations/translate';

const MAX_GOAL = 200;

const isCapped = (day: Pace['today']) => day.target < day.goal;
const isDone = (day: Pace['today']) => day.left === 0;

/** Today: applied / target (the goal capped by today's new offers), what is left, the backlog, and the goal itself. */
export function TodayGoal({ pace }: { pace: Pace }) {
	const { today, backlog } = pace;
	const [goal, setGoal] = useState(String(today.goal));
	const save = useSaveDailyGoal();

	const progress = `${today.applied} / ${today.target}`;
	const status = isDone(today) ? t('Goal reached for today') : t('{count} left for today', { count: today.left });
	const capNote = isCapped(today)
		? t("Only {count} new offers today, so today's target is {target} instead of {goal}.", {
				count: today.new,
				target: today.target,
				goal: today.goal,
			})
		: t('{count} new offers today.', { count: today.new });
	const backlogText = t('Waiting for you: {interesting} interesting, {starred} starred not applied to yet.', {
		interesting: backlog.interesting,
		starred: backlog.starred,
	});

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		save.mutate(Math.min(MAX_GOAL, Math.max(1, Number(goal) || 1)));
	}

	return (
		<article className='stack-sm rounded-md border p-4' aria-label={t('Today')}>
			<h3 className='text-sm font-semibold'>{t('Today')}</h3>
			<p>
				<strong className='text-2xl'>{progress}</strong> {t('applications')} · {status}
			</p>
			<p className='text-subtle'>{capNote}</p>
			<p className='text-subtle'>{backlogText}</p>
			<form className='cluster' onSubmit={handleSubmit}>
				<Label className='cluster font-normal'>
					{t('Daily goal')}
					<Input
						type='number'
						min={1}
						max={MAX_GOAL}
						className='w-20'
						value={goal}
						onChange={e => setGoal(e.target.value)}
					/>
				</Label>
				<Button type='submit' size='sm' variant='outline' disabled={save.isPending}>
					{t('Save goal')}
				</Button>
			</form>
		</article>
	);
}
