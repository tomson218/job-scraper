// All Polish texts, by area of the panel. The keys (English texts) are the only texts t() accepts.
import { commonPl } from '@/shared/i18n/pl/common';
import { cvPl } from '@/shared/i18n/pl/cv';
import { insightsPl } from '@/shared/i18n/pl/insights';
import { offersPl } from '@/shared/i18n/pl/offers';
import { settingsPl } from '@/shared/i18n/pl/settings';

export const dictionary = { ...commonPl, ...offersPl, ...cvPl, ...settingsPl, ...insightsPl };

export type TextKey = keyof typeof dictionary;
