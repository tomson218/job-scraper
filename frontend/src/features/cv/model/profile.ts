import type { CvProfile } from '@/features/cv/types/cvProfile';

const newId = () => 'cv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const blankProfile = (name: CvProfile['name']): CvProfile => ({
	id: newId(),
	name,
	roles: [],
	skills: [],
	years: 0,
	level: 'junior',
	file: null,
});
export const mergeSkills = (have: CvProfile['skills'], add: CvProfile['skills']) => {
	const lower = new Set(have.map(s => s.toLowerCase()));
	const added = add.filter(s => !lower.has(s.toLowerCase()));
	return { skills: [...have, ...added], added };
};

/** Changes the profiles list (always from the previous value). */
export type ProfilesUpdate = (fn: (prev: CvProfile[]) => CvProfile[]) => void;
