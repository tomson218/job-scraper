import { useCallback } from 'react';
import { toast } from 'sonner';
import { useFollowup } from '@/features/offers/api/mutations/useFollowup';
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import { useKeepOfferText } from '@/features/offers/hooks/useKeepOfferText';
import type { OfferAction } from '@/features/offers/types/actions';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { CvMatch } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';
import type { FollowupAction } from '@/features/offers/types/requests';
import type { OfferStatus } from '@/features/offers/types/status';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const DONE_MSG: Partial<Record<OfferStatus, TextKey>> = {
	rejected: 'Offer rejected',
	hidden: 'Offer hidden',
	applied: 'Marked as applied',
	interesting: 'Marked as interesting',
	new: 'Restored',
	interview: 'Interview – good luck!',
};
const FOLLOWUP_MSG: Record<FollowupAction, TextKey> = {
	reminded: 'Reminder saved – the counter restarts',
	replied: 'Reply saved – the counter restarts',
	declined: 'Moved to rejected',
	interview: 'Moved to "Interview"',
};

const isFollowupAction = (act: OfferAction): act is `followup:${FollowupAction}` => act.startsWith('followup:');
const isStarAction = (act: OfferAction) => act === 'star';
/** Dialogs an offer action can open instead of saving something. */
export interface OfferDialogs {
	setNoteFor: (offer: Offer) => void;
	setLinkFor: (offer: Offer) => void;
	setTextFor: (offer: Offer) => void;
	setHistoryFor: (offer: Offer) => void;
	setInterviewFor: (offer: Offer) => void;
	setEditFor: (offer: Offer) => void;
}

/** Actions on a single offer: status, star, follow-up and applying with a chosen CV. */
export function useOfferActions(
	filters: Filters,
	paging: Paging,
	{ setNoteFor, setLinkFor, setTextFor, setHistoryFor, setInterviewFor, setEditFor }: OfferDialogs,
) {
	const patch = usePatchOffer(filters, paging);
	const followup = useFollowup();
	const keepText = useKeepOfferText();
	const patchMutate = patch.mutate;
	const followupMutate = followup.mutate;
	const onAction = useCallback(
		(o: Offer, act: OfferAction) => {
			if (act === 'note') return setNoteFor(o);
			if (act === 'company_link') return setLinkFor(o);
			if (act === 'edit_offer') return setEditFor(o);
			if (act === 'text') return setTextFor(o);
			if (act === 'history') return setHistoryFor(o);
			if (act === 'interview_date') return setInterviewFor(o);
			if (isFollowupAction(act)) {
				const action = act.slice('followup:'.length) as FollowupAction;
				return followupMutate(
					{ uid: o.uid, action },
					{
						onSuccess: () => toast.success(t(FOLLOWUP_MSG[action])),
						onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
					},
				);
			}
			const body = isStarAction(act)
				? { starred: o.starred ? 0 : 1 }
				: { status: (o.status === act ? 'new' : act) as OfferStatus };
			// a status change can take the offer out of the tab (and its star away) – Undo puts both back as they were
			const undo = () =>
				patchMutate(
					{ uid: o.uid, patch: { status: o.status, starred: o.starred } },
					{
						onSuccess: () => toast.success(t('Change undone')),
						onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
					},
				);
			patchMutate(
				{ uid: o.uid, patch: body },
				{
					onSuccess: () => {
						if (body.status)
							toast.success(t(DONE_MSG[body.status] ?? 'Saved'), {
								action: { label: t('Undo'), onClick: undo },
							});
						keepText([o.uid], body.status);
					},
					onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
				},
			);
		},
		[
			patchMutate,
			followupMutate,
			keepText,
			setNoteFor,
			setLinkFor,
			setTextFor,
			setHistoryFor,
			setInterviewFor,
			setEditFor,
		],
	);

	const onApply = useCallback(
		(o: Offer, cv: CvMatch) => {
			window.open(o.url, '_blank', 'noopener,noreferrer');
			patchMutate(
				{ uid: o.uid, patch: { status: 'applied', applied_cv: cv.profile } },
				{
					onSuccess: () => {
						toast.success(t('Applied with CV "{name}"', { name: cv.profile_name }), {
							description: cv.has_file
								? t('Download the CV file from the "Apply" list.')
								: t('This profile has no file. Add one in "My CVs".'),
						});
						keepText([o.uid], 'applied');
					},
					onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
				},
			);
		},
		[patchMutate, keepText],
	);

	return { onAction, onApply };
}
