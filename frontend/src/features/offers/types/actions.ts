// Akcje użytkownika na ofertach (przyciski przy ofercie i pasek akcji na zaznaczonych).
import type { Offer } from "@/features/offers/types/offer";

/** Przycisk przy pojedynczej ofercie. */
export type OfferAction = Offer["status"] | "star" | "note";

/** Akcja z paska na zaznaczonych ofertach. */
export type BulkAction =
  | { type: "move"; status: Offer["status"] }
  | { type: "star" }
  | { type: "unstar" }
  | { type: "alive" }
  | { type: "clear" };
