// Akcje użytkownika na ofertach (przyciski przy ofercie i pasek akcji na zaznaczonych).
import type { OfferStatus } from "@/features/offers/types/status";

/** Przycisk przy pojedynczej ofercie. */
export type OfferAction = OfferStatus | "star" | "note";

/** Akcja z paska na zaznaczonych ofertach. */
export type BulkAction =
  | { type: "move"; status: OfferStatus }
  | { type: "star" }
  | { type: "unstar" }
  | { type: "alive" }
  | { type: "clear" };
