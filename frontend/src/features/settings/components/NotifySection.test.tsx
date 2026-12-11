import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openNotifySection() {
	const r = renderRoute('/settings');
	await screen.findByDisplayValue(/C#\|\.NET/); // form loaded from /api/config
	const section = screen.getByRole('heading', { name: /E-mail notifications/ }).closest('section')!;
	return { ...r, section, form: section.closest('form')! };
}

describe('Settings → email notifications', () => {
	it('saves the SMTP settings and then sends a test email', async () => {
		const { user, section, form } = await openNotifySection();

		await user.click(within(section).getByRole('switch', { name: 'Send notifications' }));
		await user.type(within(section).getByLabelText('SMTP server'), 'smtp.gmail.com');
		await user.type(within(section).getByLabelText(/Password/), 'tajne');
		await user.type(within(section).getByLabelText('Send to'), 'ja@example.com');
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(db.config.notify.smtp_host).toBe('smtp.gmail.com'));
		await user.click(within(section).getByRole('button', { name: /Send a test e-mail/ }));
		const toast = await screen.findByText('Test e-mail sent to ja@example.com');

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
			toast: 'Test e-mail sent to ja@example.com',
		};

		expect(result).toEqual(expected);
	});

	it('shows the server error when the test email cannot be sent', async () => {
		const { user, section } = await openNotifySection();

		await user.click(within(section).getByRole('button', { name: /Send a test e-mail/ }));

		const result = (await screen.findByText(/Not sent:/)).textContent;
		const expected = 'Not sent: fill in the SMTP server and the recipient address';

		expect(result).toBe(expected);
	});
});
