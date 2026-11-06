/** Only a configured, server-side delivery channel may send recovery or invitation links. */
export async function sendAdminMail(to: string, subject: string, url: string): Promise<void> {
  const key = process.env.ADMIN_RESEND_API_KEY;
  const from = process.env.ADMIN_AUTH_FROM_EMAIL;
  if (!key || !from) throw new Error('Admin mail delivery is not configured');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text: `${subject}\n\n${url}` }),
  });
  if (!response.ok) throw new Error('Admin mail delivery failed');
}
