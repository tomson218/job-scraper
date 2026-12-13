// Where to go once the user is logged in: back to the page that sent them to /login, otherwise the offer list.

export const HOME_PATH = '/offers/active';

/** What ProtectedRoute puts into the router state when it sends a guest to /login. */
export interface FromState {
	from: { pathname: string; search?: string };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const hasPathname = (v: unknown): v is FromState['from'] => isObject(v) && typeof v.pathname === 'string';
const isFromState = (state: unknown): state is FromState => isObject(state) && hasPathname(state.from);
const isAuthPage = (pathname: string) => pathname === '/login' || pathname === '/register';

export function afterLoginPath(state: unknown): string {
	if (!isFromState(state)) return HOME_PATH;
	const { pathname, search = '' } = state.from;
	if (isAuthPage(pathname)) return HOME_PATH;
	return `${pathname}${search}`;
}
