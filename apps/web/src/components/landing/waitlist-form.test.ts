import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/actions/waitlist', () => ({ joinWaitlist: vi.fn() }));
const { WaitlistFormView } = await import('./waitlist-form');

const values = {
  fullName: 'María José Ñañez',
  email: 'ana@startup',
  profile: '',
  country: 'Peru',
  companyName: 'Kallpa',
  consent: false,
};
const render = (
  result: Parameters<typeof WaitlistFormView>[0]['result'],
  pending = false,
  locale: 'es' | 'en' = 'es',
) =>
  renderToStaticMarkup(
    createElement(WaitlistFormView, { result, pending, values, onChange: () => {}, locale }),
  );

describe('waitlist form', () => {
  it('starts with an enabled submit and no error summary', () => {
    const html = render(null);
    expect(html).not.toContain('role="alert"');
    expect(html).toMatch(
      /<button[^>]*type="submit"(?![^>]*disabled)[^>]*>Unirme a la lista de espera/,
    );
  });

  it('shows a linked error summary, marks invalid fields and keeps typed values', () => {
    const html = render({
      ok: false,
      error: 'Revisa los campos marcados.',
      fieldErrors: { email: 'Revisa tu correo.', consent: 'Marca la casilla.' },
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain('href="#waitlist-email"');
    expect(html).toContain('href="#waitlist-consent"');
    expect(html).toMatch(
      /id="waitlist-email"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="waitlist-email"/,
    );
    expect(html).toMatch(/id="waitlist-consent"[^>]*aria-invalid="true"/);
    expect(html).toContain('value="ana@startup"');
    expect(html).toContain('value="Kallpa"');
  });

  it('announces a pending submit and blocks a second click', () => {
    const html = render(null, true);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Enviando…');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled/);
  });

  it('asks for the person’s name first, required, with a length limit', () => {
    const html = render(null);
    expect(html).toContain('¿Cómo te llamas?');
    expect(html.indexOf('id="waitlist-name"')).toBeLessThan(html.indexOf('id="waitlist-email"'));
    expect(html).toMatch(
      /id="waitlist-name"[^>]*maxLength="100"|maxLength="100"[^>]*id="waitlist-name"/i,
    );
    expect(html).toMatch(/autoComplete="name"/i);
    expect(html).toContain('value="María José Ñañez"');
  });

  it('links a name error from the summary', () => {
    const html = render({
      ok: false,
      error: 'Revisa los campos marcados.',
      fieldErrors: { fullName: 'Escribe tu nombre.' },
    });
    expect(html).toContain('href="#waitlist-name"');
    expect(html).toMatch(
      /id="waitlist-name"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="waitlist-name"/,
    );
  });

  it('thanks the person by name, without claiming the email was delivered', () => {
    const html = render({ ok: true, name: 'María' });
    expect(html).toContain('role="status"');
    expect(html).toContain('¡Gracias por sumarte, María!');
    expect(html).toContain('Si tu registro es nuevo, te enviaremos un mensaje de bienvenida');
    expect(html).toContain('Equipo fundador de Fondealo');
    expect(html).not.toMatch(/entregad|delivered/i);
    expect(html).not.toContain('<form');
  });

  it('escapes the echoed name', () => {
    const html = render({ ok: true, name: '<img src=x>' });
    expect(html).not.toContain('<img src=x>');
  });

  it('speaks English when asked', () => {
    expect(render(null, false, 'en')).toContain('What is your name?');
    expect(render({ ok: true, name: 'Ana' }, false, 'en')).toContain('Thank you for joining, Ana!');
  });

  it('shows the consent notice before the checkbox and ties the checkbox to it', () => {
    const html = render(null);
    expect(html).toContain('Antes de enviar, revisa cómo usaremos tus datos');
    expect(html.match(/<dt/g)).toHaveLength(6);
    expect(html).toContain('Quién más los procesa');
    expect(html.indexOf('id="waitlist-consent-notice"')).toBeLessThan(
      html.indexOf('id="waitlist-consent"'),
    );
    expect(html).toMatch(/id="waitlist-consent"[^>]*aria-describedby="waitlist-consent-notice"/);
    expect(html).toContain('He leído esta información y acepto');
    expect(html).toMatch(/href="\/privacidad" target="_blank" rel="noopener"/);
    expect(html).not.toMatch(/entrevista/i);
    expect(render(null, false, 'en')).toMatch(/href="\/en\/privacy"/);
  });
});
