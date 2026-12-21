import { Fragment, type ReactNode } from 'react';
import { useLanguage } from '@/shared/translations/useLanguage';

/**
 * Renders the panel again from scratch when the language changes, so every t() call gives the new text. Kept below
 * the providers: the React Query cache (and so the loaded data) survives the switch; unsaved form edits do not.
 */
export function LanguageBoundary({ children }: { children: ReactNode }) {
	const language = useLanguage();
	return <Fragment key={language}>{children}</Fragment>;
}
