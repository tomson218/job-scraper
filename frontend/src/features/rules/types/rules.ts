// Automatic rules (POST /api/rules/preview | apply | undo).
import type { Offer } from '@/features/offers/types/offer';
import type { Config } from '@/features/settings/types/config';

export interface RulePreviewItem {
	id: string;
	name: string;
	count: number;
	samples: (Pick<Offer, 'uid' | 'title'> & { company: string })[];
}

export interface RulesPreview {
	/** offers the rules may touch (new, not starred, not changed by a rule before) */
	candidates: number;
	total: number;
	/** candidates whose pages were never read (unknown years of experience) */
	unchecked_uids: Offer['uid'][];
	rules: RulePreviewItem[];
}

export interface RulesApplyResult {
	batch: number | null;
	total: number;
	by_rule: Record<string, number>;
}

export interface RulesUndoResult {
	reverted: number;
	skipped: number;
}

/** Unsaved settings for the preview (from the form). */
export type RulesPreviewBody = Partial<Pick<Config, 'rules' | 'blacklist' | 'title_groups' | 'my_voivodeships'>>;
