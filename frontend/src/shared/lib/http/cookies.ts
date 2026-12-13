// Reading the cookies JavaScript is allowed to see. The JWTs themselves are HttpOnly – only their CSRF values are readable.

const cookiePairs = () => document.cookie.split('; ').map(pair => pair.split('='));

/** Value of a cookie, or '' when there is none. */
export function readCookie(name: string): string {
	const found = cookiePairs().find(([key]) => key === name);
	return found ? decodeURIComponent(found.slice(1).join('=')) : '';
}
