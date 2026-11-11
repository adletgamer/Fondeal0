import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/lib/actions/kyb', () => ({ submitKyb: vi.fn() }));
const { KybWizard, hasProfilePrefill, profileFieldError } = await import('./kyb-wizard');
const { AppLocaleProvider } = await import('./app-locale-provider');

const PROFILE = {
  legalName: 'Café Andino SAC',
  country: 'Peru',
  sector: 'Retail',
  foundedYear: '2019',
  revenueBand: '$5k – $25k / month',
};

const render = (initial?: Partial<typeof PROFILE>, locale: 'es' | 'en' = 'es') =>
  renderToStaticMarkup(
    <AppLocaleProvider locale={locale}>
      <KybWizard initial={initial} />
    </AppLocaleProvider>,
  );

describe('hasProfilePrefill', () => {
  it('needs every identity field from the profile', () => {
    expect(hasProfilePrefill(PROFILE)).toBe(true);
    expect(hasProfilePrefill({ ...PROFILE, foundedYear: '' })).toBe(false);
    expect(hasProfilePrefill({ ...PROFILE, legalName: '  ' })).toBe(false);
    expect(hasProfilePrefill(undefined)).toBe(false);
  });
});

describe('profileFieldError', () => {
  it('accepts a complete profile and names the first bad field', () => {
    expect(profileFieldError(PROFILE)).toBeNull();
    expect(profileFieldError({ ...PROFILE, sector: 'Unknown' })).toBe(
      'Selecciona el sector de tu empresa.',
    );
    expect(profileFieldError({ ...PROFILE, foundedYear: '1800' })).toBe(
      'Ingresa un año de fundación válido.',
    );
  });
});

describe('KybWizard first step', () => {
  it('shows profile answers as a summary and asks only for what is new', () => {
    const html = render(PROFILE);
    expect(html).toContain('Confirma los datos de tu empresa');
    expect(html).toContain('Café Andino SAC');
    expect(html).toContain('Editar estos datos');
    expect(html).not.toContain('placeholder="Café Andino SAC"');
    expect(html).not.toContain('Ventas mensuales (aprox.)</label>');
    expect(html).toContain('Correo de contacto');
    // The summary values still travel with the final submit.
    expect(html).toContain('name="legalName" value="Café Andino SAC"');
  });

  it('asks for monthly sales when the profile has none, as for a pre-revenue startup', () => {
    const html = render({ ...PROFILE, revenueBand: '' });
    expect(html).toContain('Confirma los datos de tu empresa');
    expect(html).toMatch(/<select[^>]*>.*Menos de US\$ 5 mil al mes/s);
  });

  it('keeps the full form when there is no profile', () => {
    const html = render(undefined);
    expect(html).toContain('Cuéntanos sobre tu empresa');
    expect(html).toContain('placeholder="Café Andino SAC"');
    expect(html).not.toContain('Editar estos datos');
  });

  it('translates the summary', () => {
    const html = render(PROFILE, 'en');
    expect(html).toContain('Confirm your company details');
    expect(html).toContain('Edit these details');
  });
});
