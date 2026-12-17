// The skills filter: which skill chips to show and adding a typed skill (no React).

const sameSkill = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
const isKnown = (list: string[], name: string) => list.some(sameSkill(name));

/** Chips of the filter: the quick picks (CV skills), then chosen skills that are not among them (typed ones). */
export function skillChoices(options: string[], chosen: string[]): string[] {
	return [...options, ...chosen.filter(name => !isKnown(options, name))];
}

/** Adds a typed skill (trimmed, at most 60 characters) unless it is already chosen (case ignored). */
export function addSkill(chosen: string[], typed: string): string[] {
	const name = typed.trim().slice(0, 60);
	if (!name) return chosen;
	if (isKnown(chosen, name)) return chosen;
	return [...chosen, name];
}

/** Values of "at least N of the chosen skills": 1 … number of chosen skills. */
export const atLeastValues = (total: number): number[] => Array.from({ length: total }, (_, i) => i + 1);
