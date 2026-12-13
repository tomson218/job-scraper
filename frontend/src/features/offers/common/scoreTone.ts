/** How good a CV match score is – shared by the fit badge and the "Apply" menu. */
export type Tone = 'hi' | 'mid' | 'lo';

export const TONE_CLASS: Record<Tone, string> = {
	hi: 'text-primary',
	mid: 'text-star',
	lo: 'text-muted-foreground',
};

const isHighScore = (score: number) => score >= 70;
const isMidScore = (score: number) => score >= 45;

export function scoreTone(score: number): Tone {
	if (isHighScore(score)) return 'hi';
	if (isMidScore(score)) return 'mid';
	return 'lo';
}
