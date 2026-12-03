import type { ReactNode } from 'react';

/** One badge in the list of offer details. */
export const BadgeItem = ({ children }: { children: ReactNode }) => <li className='contents'>{children}</li>;
