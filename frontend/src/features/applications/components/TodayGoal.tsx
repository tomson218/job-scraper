import { useState, type FormEvent } from 'react';
import { Button } from '@/shared/components/ui/button';
import { useSaveDailyGoal } from '@/features/applications/api/mutations/useSaveDailyGoal';
import type { Pace } from '@/features/applications/types/pace';

const MAX_GOAL = 200;

const isCapped = (t: Pace['today']) => t.target < t.goal;
const isDone = (t: Pace['today']) => t.left === 0;

/** Today: applied / target (the goal capped by today's new offers), what is left, the backlog, and the goal itself. */
export function TodayGoal({ pace }: { pace: Pace }) {
	const { today, backlog } = pace;
	const [goal, setGoal] = useState(String(today.goal));
	const save = useSaveDailyGoal();

	const progress = `${today.applied} / ${today.target}`;
	const status = isDone(today) ? 'Goal reached for today' : `${today.left} left for today`;
	const capNote = isCapped(today)
		? `Only ${today.new} new offers today, so today's target is ${today.target} instead of ${today.goal}.`
		: `${today.new} new offers today.`;
	const backlogText = `Waiting for you: ${backlog.interesting} interesting, ${backlog.starred} starred not applied to yet.`;

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		save.mutate(Math.min(MAX_GOAL, Math.max(1, Number(goal) || 1)));
	}

	return (
		<article className='stack-sm rounded-md border p-4' aria-label='Today'>
			<h3 className='text-sm font-semibold'>Today</h3>
			<p>
				<strong className='text-2xl'>{progress}</strong> applications · {status}
			</p>
			<p className='text-subtle'>{capNote}</p>
			<p className='text-subtle'>{backlogText}</p>
			<form className='cluster' onSubmit={handleSubmit}>
				<label className='cluster text-sm'>
					Daily goal
					<input
						type='number'
						min={1}
						max={MAX_GOAL}
						className='h-9 w-20 rounded-md border bg-background px-2'
						value={goal}
						onChange={e => setGoal(e.target.value)}
					/>
				</label>
				<Button type='submit' size='sm' variant='outline' disabled={save.isPending}>
					Save goal
				</Button>
			</form>
		</article>
	);
}
