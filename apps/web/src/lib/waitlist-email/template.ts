import { firstName, type WaitlistLocale } from '../waitlist';

/**
 * The founder's welcome email for a new waitlist entry. Pure, so it can be
 * previewed and tested without sending anything. Only the contact's first
 * name is interpolated, always escaped; no business data, tokens or claims.
 */
export interface WelcomeEmail {
  subject: string;
  html: string;
  text: string;
}

const SITE = 'https://fondealo.xyz';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const COPY = {
  es: {
    subject: (name: string) => `Bienvenido a Fondealo, ${name}. Esto recién comienza.`,
    greeting: (name: string) => `Hola, ${name}:`,
    paragraphs: [
      'Soy Alejandra, parte del equipo fundador de Fondealo.',
      'Quería agradecerte personalmente por unirte a nuestra comunidad.',
      'Estamos construyendo Fondealo con una idea en mente: explorar una manera más clara, segura y útil de organizar y presentar información empresarial para generar confianza.',
      'Y creemos que las mejores soluciones no se construyen únicamente desde el código, sino también escuchando a quienes emprenden y enfrentan estos desafíos todos los días.',
      'Tu registro ya fue recibido.',
      'Durante las próximas semanas compartiremos nuestros avances, aprendizajes y oportunidades para participar en el desarrollo del producto, de acuerdo con las preferencias que hayas autorizado.',
      'Si aceptaste participar en entrevistas, podríamos contactarte para conocer tu experiencia.',
      'Gracias por acompañarnos desde esta etapa.',
    ],
    signature: ['Alejandra', 'Equipo fundador · Fondealo'],
    reply: 'Puedes responder a este correo: lo leo yo.',
    legal:
      'Importante: unirte a la lista de espera no constituye una solicitud de financiamiento, una oferta de inversión, una aprobación de crédito ni una verificación KYB.',
    why: 'Recibes este mensaje porque te registraste en la lista de espera de Fondealo. Si no fuiste tú, ignóralo o respóndenos y borraremos tus datos.',
    preheader: 'Gracias por sumarte. Tu registro ya fue recibido.',
  },
  en: {
    subject: (name: string) => `Welcome to Fondealo, ${name}. This is just the beginning.`,
    greeting: (name: string) => `Hi ${name},`,
    paragraphs: [
      'I am Alejandra, part of the founding team at Fondealo.',
      'I wanted to thank you personally for joining our community.',
      'We are building Fondealo with one idea in mind: exploring a clearer, safer and more useful way to organize and present business information to build trust.',
      'We believe the best solutions are not built from code alone, but also by listening to the people who start businesses and face these challenges every day.',
      'Your registration has been received.',
      'Over the coming weeks we will share our progress, what we learn and opportunities to take part in building the product, in line with the preferences you authorized.',
      'If you agreed to take part in interviews, we may contact you to learn about your experience.',
      'Thank you for joining us at this early stage.',
    ],
    signature: ['Alejandra', 'Founding team · Fondealo'],
    reply: 'You can reply to this email: I read every reply.',
    legal:
      'Important: joining the waitlist is not a financing application, an investment offer, a credit approval or a KYB verification.',
    why: 'You are receiving this because you joined the Fondealo waitlist. If it was not you, ignore it or reply and we will delete your data.',
    preheader: 'Thank you for joining. Your registration has been received.',
  },
} as const;

export function welcomeEmail(fullName: string, locale: WaitlistLocale): WelcomeEmail {
  const t = COPY[locale];
  const name = firstName(fullName) ?? fullName.trim();

  const text = [
    t.greeting(name),
    '',
    ...t.paragraphs.flatMap((p) => [p, '']),
    ...t.signature,
    'fondealo.xyz',
    '',
    t.reply,
    '',
    t.legal,
    t.why,
  ].join('\n');

  const p = (body: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1f2937;">${body}</p>`;

  const html = `<!doctype html>
<html lang="${locale === 'en' ? 'en' : 'es'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(t.subject(name))}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(t.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f5;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;">
<tr><td style="padding:32px 32px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<p style="margin:0 0 28px;font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#047857;">Fondealo</p>
${p(`<strong>${escapeHtml(t.greeting(name))}</strong>`)}
${t.paragraphs.map((body) => p(escapeHtml(body))).join('\n')}
<p style="margin:24px 0 4px;font-size:16px;font-weight:600;color:#111827;">${escapeHtml(t.signature[0])}</p>
<p style="margin:0 0 4px;font-size:14px;color:#4b5563;">${escapeHtml(t.signature[1])}</p>
<p style="margin:0 0 24px;font-size:14px;"><a href="${SITE}" style="color:#047857;text-decoration:underline;">fondealo.xyz</a></p>
<p style="margin:0 0 24px;font-size:14px;color:#4b5563;">${escapeHtml(t.reply)}</p>
</td></tr>
<tr><td style="padding:16px 32px 28px;border-top:1px solid #e5e7eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#6b7280;">${escapeHtml(t.legal)}</p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#6b7280;">${escapeHtml(t.why)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: t.subject(name), html, text };
}
