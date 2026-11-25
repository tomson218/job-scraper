/** Adds / removes a value from a list (multiple choice in the filters). */
export const toggle = <T>(list: T[], v: T): T[] => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
