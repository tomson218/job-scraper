// Typy stanu widoku listy ofert (zaznaczenie, słowniki nazw, aktualizacje filtrów / strony).
import type { CvProfile } from "@/features/cv/types/cvProfile";
import type { LabeledKey, SourceInfo } from "@/features/meta/types/meta";
import type { Filters, Paging } from "@/features/offers/types/filters";
import type { Offer } from "@/features/offers/types/offer";

/** Zaznaczone oferty – także z innych stron („zaznacz wszystkie pasujące”). */
export type OfferSelection = Set<Offer["uid"]>;

/** Kliknięcie checkboxa oferty; `shift` = zaznacz zakres od ostatnio klikniętej. */
export type OfferPickHandler = (uid: Offer["uid"], checked: boolean, shift: boolean) => void;

/** Klucz portalu -> nazwa wyświetlana. */
export type SourceNames = Record<SourceInfo["key"], SourceInfo["name"]>;
/** Klucz (województwa, typu umowy) -> etykieta. */
export type LabelNames = Record<LabeledKey[0], LabeledKey[1]>;
/** Id profilu CV -> nazwa profilu. */
export type CvNames = Record<CvProfile["id"], CvProfile["name"]>;

/** Zmiana filtrów (zakładka jest w ścieżce URL, więc bez `status`). */
export type FiltersUpdate = (patch: Partial<Omit<Filters, "status">>) => void;
/** Zmiana strony / rozmiaru strony. */
export type PagingUpdate = (patch: Partial<Paging>) => void;
