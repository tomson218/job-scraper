import { Button } from '@/shared/components/ui/button';
import { useSaveLanguage } from '@/features/settings/api/mutations/useSaveLanguage';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';
import { useLanguage } from '@/shared/translations/useLanguage';

/** Header part: EN / PL – switches the panel language and saves it to the account. */
export function LanguageToggle() {
	const language = useLanguage();
	const save = useSaveLanguage();
	const isCurrent = (l: Language) => l === language;

	const choose = (l: Language) => {
		if (isCurrent(l)) return;
		save.mutate(l);
	};

	return (
		<li role='group' aria-label={t('Panel language')} className='flex items-center'>
			{LANGUAGES.map(l => (
				<Button
					key={l}
					variant='ghost'
					size='sm'
					lang={l}
					title={LANGUAGE_NAMES[l]}
					aria-pressed={isCurrent(l)}
					className='aria-pressed:bg-accent aria-pressed:font-semibold'
					onClick={() => choose(l)}>
					{l.toUpperCase()}
				</Button>
			))}
		</li>
	);
}
