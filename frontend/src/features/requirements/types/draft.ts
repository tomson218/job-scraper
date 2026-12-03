// The requirements form keeps text in its inputs – numbers and lists are converted when saving.
import type { Requirements } from '@/features/requirements/types/requirements';

type NumberKey = 'min_salary_uop' | 'min_salary_b2b' | 'desired_salary' | 'max_km' | 'max_minutes';
type ListKey = 'avoid_skills' | 'want_skills' | 'benefits';

/** Numbers and lists as the text typed in the inputs (lists: one item per line or comma separated). */
export type RequirementsDraft = Omit<Requirements, NumberKey | ListKey> & Record<NumberKey | ListKey, string>;
