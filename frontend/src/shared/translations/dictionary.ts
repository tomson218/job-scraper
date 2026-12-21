// All Polish texts, by area of the panel. The keys (English texts) are the only texts t() accepts.
import { categoriesPl } from '@/shared/translations/pl/categories';
import { commonPl } from '@/shared/translations/pl/common';
import { cvPl } from '@/shared/translations/pl/cv';
import { googlePl } from '@/shared/translations/pl/google';
import { insightsPl } from '@/shared/translations/pl/insights';
import { offerActionsPl } from '@/shared/translations/pl/offerActions';
import { offerFiltersPl } from '@/shared/translations/pl/offerFilters';
import { offersPl } from '@/shared/translations/pl/offers';
import { searchPl } from '@/shared/translations/pl/search';
import { sectionsPl } from '@/shared/translations/pl/sections';
import { settingsPl } from '@/shared/translations/pl/settings';

export const dictionary = {
	...commonPl,
	...offersPl,
	...offerActionsPl,
	...offerFiltersPl,
	...sectionsPl,
	...cvPl,
	...settingsPl,
	...googlePl,
	...searchPl,
	...insightsPl,
	...categoriesPl,
};

export type TextKey = keyof typeof dictionary;
