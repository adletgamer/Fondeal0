import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FlowState } from '@/lib/readiness/flow';

vi.mock('@/lib/actions/waitlist', () => ({ joinWaitlist: vi.fn() }));
const { ReadinessCheckView } = await import('./readiness-check');
const { INITIAL_FLOW } = await import('@/lib/readiness/flow');
const { READINESS_DISCLAIMER } = await import('@/lib/readiness/questions');

const render = (
  state: FlowState,
  attribution?: Parameters<typeof ReadinessCheckView>[0]['attribution'],
) =>
  renderToStaticMarkup(
    <ReadinessCheckView state={state} dispatch={() => {}} attribution={attribution} />,
  );

const answers = {
  identity: 'organized',
  evidence: 'partial',
  finance: 'not_yet',
  provenance: 'partial',
  presentation: 'not_yet',
  maintenance: 'organized',
} as const;
const result = (segment: 'Startup' | 'Business'): FlowState => ({
  stage: 'result',
  segment,
  startupStage: segment === 'Startup' ? 'Revenue' : null,
  index: 5,
  answers,
});

describe('readiness check view', () => {
  it('opens on the introduction with one call to action', () => {
    const html = render(INITIAL_FLOW);
    expect(html).toContain('Business Readiness Check');
    expect(html).toContain('¿Qué tan organizada está la información de tu empresa?');
    expect(html).toContain('No necesitas subir documentos.');
    expect(html).toContain('Comenzar diagnóstico');
    expect(html).not.toContain('type="email"');
  });

  it('offers both segments and, for a startup, its stage', () => {
    const base = { ...INITIAL_FLOW, stage: 'segment' as const };
    const empty = render(base);
    expect(empty).toContain('Startup');
    expect(empty).toContain('MYPE');
    expect(empty).not.toContain('¿En qué etapa está tu startup?');
    expect(empty).toMatch(/<button[^>]*disabled=""[^>]*>Continuar/);

    const startup = render({ ...base, segment: 'Startup' });
    expect(startup).toContain('¿En qué etapa está tu startup?');
    expect(startup).toContain('Startup con ingresos');
    expect(startup).toContain('Elige la etapa de tu startup para continuar.');

    const ready = render({ ...base, segment: 'Startup', startupStage: 'PreSeed' });
    expect(ready).not.toMatch(/<button[^>]*disabled=""[^>]*>Continuar/);
  });

  it('shows one question at a time with progress and segment wording', () => {
    const q = { ...INITIAL_FLOW, stage: 'question' as const, index: 2 };
    const startup = render({ ...q, segment: 'Startup', startupStage: 'PreSeed' });
    expect(startup).toContain('Pregunta 3 de 6');
    expect(startup).toContain('aria-valuenow="3"');
    expect(startup).toContain('proyecciones');
    expect(startup.match(/type="radio"/g)).toHaveLength(3);
    expect(startup).toContain('Atrás');

    const business = render({ ...q, segment: 'Business' });
    expect(business).toContain('flujo de caja de tu negocio');

    const last = render({
      ...q,
      index: 5,
      segment: 'Business',
      answers: { maintenance: 'partial' },
    });
    expect(last).toContain('Ver mi resultado');
    expect(last).toMatch(/checked="" value="partial"/);
  });

  it('shows the result, dimensions, priorities and disclaimer without asking for an email first', () => {
    const html = render(result('Business'));
    expect(html).toContain('Tu información está en proceso de consolidación.');
    expect(html).toContain('Tus seis dimensiones');
    expect(html).toContain('Tus siguientes prioridades');
    expect(html).toContain('flujo de caja');
    expect(html).toContain(READINESS_DISCLAIMER);
    expect(html).toContain('Business Passport');
    // The band, never the internal number.
    expect(html).not.toMatch(/\b6\s*\/\s*12\b|puntaje/i);
    // Result comes before the form in the document.
    expect(html.indexOf('Tus seis dimensiones')).toBeLessThan(html.indexOf('type="email"'));
  });

  it('prefills the profile and posts the diagnostic and attribution with the form', () => {
    const html = render(result('Startup'), {
      utmSource: 'linkedin',
      utmMedium: 'organic',
      utmCampaign: 'brc_launch',
      utmContent: null,
      utmTerm: null,
      landingPath: '/diagnostico-empresarial',
    });
    expect(html).toMatch(/<option value="StartupRevenue" selected="">/);
    expect(html).toContain('name="readinessVersion" value="brc-v1"');
    expect(html).toContain('name="readinessSegment" value="Startup"');
    expect(html).toContain('name="readinessStage" value="Revenue"');
    expect(html).toContain('name="readinessAnswers"');
    expect(html).toContain('name="utmCampaign" value="brc_launch"');
    expect(html).not.toContain('name="utmContent"');
    expect(html).toContain('Solicitar Early Access');
    expect(html).not.toMatch(/entrevista/i);
  });
});
