// Section id -> name (the badges on the offer cards).
import type { Section } from '@/features/sections/types/section';

export type SectionNames = Record<Section['id'], Section['name']>;
