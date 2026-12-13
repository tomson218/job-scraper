// The current panel language as React state (re-renders when it changes).
import { useSyncExternalStore } from 'react';
import { getLanguage, subscribeLanguage } from '@/shared/i18n/language';

export const useLanguage = () => useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
