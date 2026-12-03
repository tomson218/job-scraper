import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openNotifySection() {
	const r = renderRoute('/settings');
	await screen.findByDisplayValue(/C#\|\.NET/); // form loaded from /api/config
	const section = screen.getByRole('heading', { name: /Powiadomienia e-mail/ }).closest('section')!;
	return { ...r, section, form: section.closest('form')! };
}

describe('Settings → email notifications', () => {
	it('saves the SMTP settings and then sends a test email', async () => {
		const { user, section, form } = await openNotifySection();

		await user.click(within(section).getByRole('switch', { name: 'Wysyłaj powiadomienia' }));
		await user.type(within(section).getByLabelText('Serwer SMTP'), 'smtp.gmail.com');
		await user.type(within(section).getByLabelText(/Hasło/), 'tajne');
		await user.type(within(section).getByLabelText('Wyślij do'), 'ja@example.com');
		await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
		await waitFor(() => expect(db.config.notify.smtp_host).toBe('smtp.gmail.com'));
		await user.click(within(section).getByRole('button', { name: /Wyślij testowy e-mail/ }));
		const toast = await screen.findByText('Wysłano testowy e-mail do ja@example.com');

		const result = {
			saved: {
				enabled: db.config.notify.enabled,
				password: db.config.notify.password,
				to: db.config.notify.to,
				hasPasswordSetField: 'password_set' in db.config.notify,
			},
			toast: toast.textContent,
		};
		const expected = {
			saved: { enabled: true, password: 'tajne', to: 'ja@example.com', hasPasswordSetField: false },
			toast: 'Wysłano testowy e-mail do ja@example.com',
		};

		expect(result).toEqual(expected);
	});

	it('shows the server error when the test email cannot be sent', async () => {
		const { user, section } = await openNotifySection();

		await user.click(within(section).getByRole('button', { name: /Wyślij testowy e-mail/ }));

		const result = (await screen.findByText(/Nie wysłano:/)).textContent;
		const expected = 'Nie wysłano: uzupełnij serwer SMTP i adres odbiorcy';

		expect(result).toBe(expected);
	});
});
