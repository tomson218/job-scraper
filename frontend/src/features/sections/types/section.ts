// The user's own named sections of offers (GET /api/sections) – they only list offers, never change them.
import type { Offer } from '@/features/offers/types/offer';

export interface Section {
	id: number;
	name: string;
	created_at: string;
	/** offers in the section */
	count: number;
}

/** Response of GET /api/sections. */
export interface SectionList {
	sections: Section[];
}

/** POST /api/sections and PATCH /api/sections/<id>. */
export type SectionName = Pick<Section, 'name'>;

/** Adding offers to / taking them out of a section. */
export interface SectionOffers {
	sectionId: Section['id'];
	uids: Offer['uid'][];
}

/** Response of adding / removing offers – how many changed. */
export interface SectionOffersResult {
	updated: number;
}
