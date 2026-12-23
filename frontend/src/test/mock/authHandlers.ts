// Backend mock: panel accounts – log in, register, refresh, log out.
import { http, HttpResponse } from 'msw';
import type { Credentials } from '@/features/auth/types/credentials';
import { api, db } from '@/test/mockDb';
import { makeUser } from '@/test/fixtures';

const isRegistered = (email: string) => email in db.accounts;
const isRightPassword = ({ email, password }: Credentials) => db.accounts[email] === password;

function startSession(email: string) {
	db.user = makeUser({ id: Object.keys(db.accounts).indexOf(email) + 1, email });
	return db.user;
}

export const authHandlers = [
	http.get(api('/auth/me'), () =>
		db.user ? HttpResponse.json(db.user) : HttpResponse.json({ error: 'not logged in' }, { status: 401 }),
	),
	http.post(api('/auth/login'), async ({ request }) => {
		const body = (await request.json()) as Credentials;
		if (!isRightPassword(body)) return HttpResponse.json({ error: 'wrong e-mail or password' }, { status: 401 });
		return HttpResponse.json(startSession(body.email));
	}),
	http.post(api('/auth/register'), async ({ request }) => {
		const body = (await request.json()) as Credentials;
		const email = body.email.toLowerCase();
		if (isRegistered(email))
			return HttpResponse.json({ error: 'an account with this e-mail already exists' }, { status: 409 });
		db.accounts = { ...db.accounts, [email]: body.password };
		return HttpResponse.json(startSession(email), { status: 201 });
	}),
	http.post(api('/auth/refresh'), () =>
		db.user ? HttpResponse.json(db.user) : HttpResponse.json({ error: 'log in first' }, { status: 401 }),
	),
	http.post(api('/auth/logout'), () => {
		db.user = null;
		return HttpResponse.json({ ok: true });
	}),
];
