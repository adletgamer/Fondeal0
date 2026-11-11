import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { APP_MESSAGES, appTranslator } from '@/lib/app-copy';
import { investorJourney } from '@/lib/investor-journey';
import { suggestLocale } from '@/lib/locale-suggestion';
import {
  TEST_FUNDS_DETAIL,
  TEST_FUNDS_LABEL,
  TestFundsNotice,
} from '@/components/test-funds-notice';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const { JourneyView } = await import('@/components/journey-view');

const investDir = fileURLToPath(new URL('.', import.meta.url));
const read = (path: string) => readFileSync(path, 'utf8');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);

describe('legal notice on every investor view', () => {
  it.each(['es', 'en'] as const)('says in %s that balances are tests and rates no offer', (l) => {
    const html = renderToStaticMarkup(<TestFundsNotice t={appTranslator(l)} />);
    const expected =
      l === 'es'
        ? ['Saldos de prueba, no es dinero real', 'no son una oferta ni un rendimiento esperado']
        : ['Test balances, not real money', 'not an offer or an expected return'];
    for (const text of expected) expect(html).toContain(text);
    expect(html).toContain('role="note"');
  });

  it('keeps the exact wording the product agreed on', () => {
    expect(TEST_FUNDS_LABEL).toBe('Saldos de prueba, no es dinero real');
    expect(TEST_FUNDS_DETAIL).toContain('Las tasas no son una oferta ni un rendimiento esperado');
  });

  it('is rendered by the invest layout, above every page', () => {
    const layout = read(join(investDir, 'layout.tsx'));
    expect(layout).toMatch(/<TestFundsNotice t=\{[^}]+\} \/>\s*\{children\}/);
  });

  it('cannot be dropped by a nested layout or dismissed', () => {
    const nested = files(investDir).filter(
      (f) => /layout\.tsx$/.test(f) && f !== join(investDir, 'layout.tsx'),
    );
    expect(nested).toEqual([]);
    const notice = read(join(investDir, '../../components/test-funds-notice.tsx'));
    expect(notice).not.toMatch(/onClick|useState|<button/);
  });
});

describe('investor journey on screen', () => {
  const html = (locale: 'es' | 'en') =>
    renderToStaticMarkup(<JourneyView journey={investorJourney()} t={appTranslator(locale)} />);

  it('links nothing but the single action while later steps do not exist', () => {
    expect(hrefs(html('es'))).toEqual(['/invest/market']);
  });

  it('would link a step only if it is given a page', () => {
    const journey = investorJourney();
    journey.steps[1] = { ...journey.steps[1]!, href: '/invest/identity' };
    const withLink = renderToStaticMarkup(
      <JourneyView journey={journey} t={appTranslator('es')} />,
    );
    expect(hrefs(withLink)).toContain('/invest/identity');
  });

  it('writes every state out in words: done, later and locked', () => {
    const es = html('es');
    expect(es.match(/Listo/g)).toHaveLength(1);
    expect(es.match(/Más adelante/g)).toHaveLength(1);
    expect(es.match(/Bloqueado/g)).toHaveLength(2);
    const en = html('en');
    expect(en).toContain('Done');
    expect(en).toContain('Later');
    expect(en.match(/Locked/g)).toHaveLength(2);
  });

  it('carries one main message and says no investment happens', () => {
    const es = html('es');
    expect(es.match(/<h2/g)).toHaveLength(1);
    expect(es).toContain('La red de inversionistas está en formación');
    expect(es).toContain('ni se realiza ninguna inversión a través de Fondealo');
    expect(html('en')).toContain('no investment takes place through Fondealo');
  });
});

describe('investor home', () => {
  const home = read(join(investDir, 'page.tsx'));

  it('shows no rate, return or risk figure', () => {
    const copy = [...home.matchAll(/'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]!).join('\n');
    expect(copy).toContain('Saldo de prueba');
    expect(copy).not.toMatch(/\bAPR\b|tasa|rendimiento|riesgo|retorno|ganancia/i);
  });

  it('has one secondary link, to the test portfolio', () => {
    expect([...home.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/invest/positions']);
  });
});

describe('Spanish and English are complete', () => {
  const sources = [
    'page.tsx',
    'loading.tsx',
    'error.tsx',
    '../../components/journey-view.tsx',
    '../../components/test-funds-notice.tsx',
    '../../lib/investor-journey.ts',
  ].map((f) => read(join(investDir, f)));

  // Literal strings passed to t(...), plus the journey copy and state labels.
  const keys = new Set<string>();
  for (const source of sources) {
    for (const m of source.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)+)'/g)) keys.add(m[1]!);
    for (const m of source.matchAll(
      /(?:title|detail|body|label|done|current|waiting|attention|blocked|upcoming):\s*'((?:[^'\\]|\\.)+)'/g,
    ))
      keys.add(m[1]!);
  }
  keys.add(TEST_FUNDS_LABEL);
  keys.add(TEST_FUNDS_DETAIL);
  keys.delete('__locale');
  // Tailwind class maps share the state names; they are not copy.
  const copy = [...keys].filter((k) => !/^(border|text|bg)-/.test(k));

  it('finds the copy it is meant to check', () => {
    expect(copy.length).toBeGreaterThan(20);
    expect(copy).toContain('Bloqueado');
  });

  it.each(copy)('has both languages for "%s"', (key) => {
    const pair = APP_MESSAGES[key];
    expect(pair, 'missing from app-messages.ts').toBeDefined();
    expect(pair![0].trim()).not.toBe('');
    expect(pair![1].trim()).not.toBe('');
    expect(pair![1]).not.toBe(pair![0]);
  });
});

describe('language suggestion by country', () => {
  it.each([
    ['PE', 'es'],
    ['MX', 'es'],
    ['es', 'es'],
    ['US', 'en'],
    ['BR', 'en'],
    ['DE', 'en'],
  ] as const)('suggests for %s -> %s', (country, expected) => {
    expect(suggestLocale({ country })).toBe(expected);
  });

  it('falls back to the browser language when the country is unknown', () => {
    expect(suggestLocale({ country: null, acceptLanguage: 'es-PE,es;q=0.9,en;q=0.8' })).toBe('es');
    expect(suggestLocale({ country: '', acceptLanguage: 'en-US,en;q=0.9' })).toBe('en');
    expect(suggestLocale({ country: 'XXL', acceptLanguage: 'pt-BR' })).toBe('en');
  });

  it('suggests nothing when there is nothing to go on', () => {
    expect(suggestLocale({})).toBeNull();
    expect(suggestLocale({ country: null, acceptLanguage: '*' })).toBeNull();
  });
});
