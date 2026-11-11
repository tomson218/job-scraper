/** Dodaj / usuń wartość z listy (wielokrotny wybór w filtrach). */
export const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
