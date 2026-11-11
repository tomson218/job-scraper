/** Status oferty zapisany w bazie. */
export type OfferStatus = "new" | "interesting" | "applied" | "rejected" | "hidden";

/** Zakładki listy: statusy + widoki złożone (nowe od ostatniego przejrzenia, aktywne, ulubione, wszystkie). */
export type Tab = "fresh" | "active" | "starred" | "interesting" | "applied" | "rejected" | "hidden" | "all";
