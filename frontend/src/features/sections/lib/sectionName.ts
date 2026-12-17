// Section names (like db_sections.MAX_NAME_LENGTH in the backend).
import type { Section } from '@/features/sections/types/section';
import type { SectionNames } from '@/features/sections/types/sectionNames';

/** characters of a section name */
export const MAX_SECTION_NAME = 60;

/** id -> name, for the badges on the offer cards. */
export const sectionNames = (sections: Section[]): SectionNames =>
	Object.fromEntries(sections.map(s => [s.id, s.name]));
