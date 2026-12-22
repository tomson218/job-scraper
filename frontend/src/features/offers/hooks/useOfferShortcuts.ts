// Offer list keyboard shortcuts: j / k – next / previous, s – star, i – interesting, r – reject,
// h – hide, a – applied, o – open the offer, x – select.
import { useEffect, useState } from 'react';
import type { OfferAction } from '@/features/offers/types/actions';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferPickHandler } from '@/features/offers/types/ui';

const ACTION_KEYS: Record<string, OfferAction> = {
	s: 'star',
	i: 'interesting',
	r: 'rejected',
	h: 'hidden',
	a: 'applied',
};
const MOVE_KEYS: Record<string, number> = { j: 1, k: -1 };

const isTypingTarget = (t: EventTarget | null) =>
	t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
const isDialogOpen = () => !!document.querySelector('[role="dialog"],[role="alertdialog"]');
const hasModifier = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
const isIgnored = (e: KeyboardEvent) => hasModifier(e) || isTypingTarget(e.target) || isDialogOpen();

const hasOffers = (offers: Offer[]) => offers.length > 0;
const isPicked = (index: number) => index >= 0;
const clamp = (i: number, length: number) => Math.min(Math.max(i, 0), length - 1);

/** Brings the active offer into view and moves the focus to it, so a screen reader reads its title. */
function scrollToOffer(uid: Offer['uid']) {
	const item = document.querySelector(`[data-uid="${CSS.escape(uid)}"]`);
	item?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	item?.querySelector<HTMLElement>('article')?.focus({ preventScroll: true });
}

interface Handlers {
	onAction: (offer: Offer, act: OfferAction) => void;
	onPick: OfferPickHandler;
	isSelected: (uid: Offer['uid']) => boolean;
}

/**
 * Returns the uid of the active (highlighted) offer; shortcuts work when you are not typing in a field and no dialog is open.
 * The POSITION is remembered, not the uid – when the offer disappears from the list (e.g. after "r"), the next one becomes active.
 */
export function useOfferShortcuts(offers: Offer[], { onAction, onPick, isSelected }: Handlers): Offer['uid'] | null {
	const [index, setIndex] = useState<number>(-1);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (isIgnored(e) || !hasOffers(offers)) return;
			const current = offers[clamp(index, offers.length)];
			const key = e.key.toLowerCase();
			if (key in MOVE_KEYS) {
				e.preventDefault();
				const nextIndex = clamp(index + MOVE_KEYS[key], offers.length);
				setIndex(nextIndex);
				scrollToOffer(offers[nextIndex].uid);
				return;
			}
			if (!isPicked(index)) return;
			if (key in ACTION_KEYS) {
				e.preventDefault();
				onAction(current, ACTION_KEYS[key]);
			} else if (key === 'o') {
				window.open(current.url, '_blank', 'noopener,noreferrer');
			} else if (key === 'x') {
				onPick(current.uid, !isSelected(current.uid), false);
			}
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	}, [offers, index, onAction, onPick, isSelected]);

	const isActive = isPicked(index) && hasOffers(offers);
	return isActive ? offers[clamp(index, offers.length)].uid : null;
}
