import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) =>
    createElement('img', { ...props, priority: undefined }),
}));
// next/font only runs inside the Next compiler.
vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font-sora-var' }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement('a', { href, ...rest }, children as never),
}));
// The real action imports Prisma and request headers; the page only needs its reference.
vi.mock('@/lib/actions/waitlist', () => ({ joinWaitlist: vi.fn() }));

const { default: HomeEs } = await import('@/app/page');
const { default: HomeEn } = await import('@/app/en/page');

const render = (C: () => unknown) => {
  const html = renderToStaticMarkup(createElement(C as never));
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return { html, text };
};
const es = render(HomeEs);
const en = render(HomeEn);

describe.each([
  ['es', es, 'es-PE', /Tu empresa tiene potencial\..*Hazlo visible\./s, '/en'],
  ['en', en, 'en', /Your company has potential\..*Make it visible\./s, '/'],
] as const)('landing page (%s)', (_l, page, lang, h1, otherHref) => {
  it('has one h1 with the promise, on two authored lines', () => {
    expect(page.html.match(/<h1/g)).toHaveLength(1);
    expect(page.html).toMatch(new RegExp(`<h1[^>]*>.*${h1.source}.*</h1>`, 's'));
  });

  it('declares its language and links to the other one', () => {
    expect(page.html).toContain(`lang="${lang}"`);
    expect(page.html).toMatch(
      new RegExp(`href="${otherHref}"[^>]*hrefLang=|hrefLang=[^>]*href="${otherHref}"`, 'i'),
    );
  });

  it('points every primary action at early access, never at an investor flow', () => {
    expect(page.html).toContain('href="#lista"');
    expect(page.html).toContain('id="lista"');
    expect(page.html).not.toContain('intent=invest');
  });

  it('keeps the sign-in route and the five nav anchors', () => {
    expect(page.html).toContain('href="/onboarding"');
    for (const id of ['plataforma', 'soluciones', 'como-funciona', 'capital', 'faq']) {
      expect(page.html).toContain(`href="#${id}"`);
      expect(page.html).toContain(`id="${id}"`);
    }
  });

  it('renders the waitlist form with its fields, honeypot and locale', () => {
    for (const name of [
      'fullName',
      'email',
      'profile',
      'country',
      'companyName',
      'consent',
      'website',
    ]) {
      expect(page.html).toContain(`name="${name}"`);
    }
    expect(page.html).toMatch(/name="locale" value="(es|en)"/);
    expect(page.html).not.toMatch(/name="consent"[^>]*checked=""/);
  });

  it('labels the hero passport as illustrative and shows the levels of backing', () => {
    expect(page.html).toMatch(/<figure[^>]*aria-label="[^"]*(ilustrativa|illustrative)/i);
    expect(page.text).toMatch(/vista ilustrativa del producto|illustrative product view/);
    const states =
      page === es
        ? ['declarado', 'documento', 'en la fuente', 'pendiente', 'cinco dimensiones']
        : ['declared', 'document', 'at the source', 'pending', 'five dimensions'];
    for (const s of states) expect(page.text).toContain(s);
  });

  it('labels the sharing view as a concept, with no interactive controls', () => {
    expect(page.text).toMatch(/vista conceptual|concept view/);
    expect(page.html).not.toContain('role="radiogroup"');
    expect(page.html).not.toContain('aria-pressed=');
  });

  it('shows the globe, the four "why" cards and the interactive views', () => {
    expect(page.html).toMatch(/role="img" aria-label="[^"]*(Latinoamérica|Latin America)/);
    expect(page.html).toContain('id="por-que"');
    expect(page.html.match(/class="why-card/g)).toHaveLength(4);
    // Passport layers and audience switch are tabs; startups come first.
    expect(page.html.match(/role="tab"/g)?.length).toBe(8);
    expect(page.html).toMatch(/role="tab"[^>]*>(Inversionistas|Investors)</);
    expect(page.html).toMatch(/aria-selected="true"[^>]*>Startups</);
  });

  it('asks the eight FAQ questions as native disclosures', () => {
    expect(page.html.match(/<details/g)).toHaveLength(8);
    expect(page.html.match(/<summary/g)).toHaveLength(8);
  });

  it('links the footer to working legal pages', () => {
    const paths = page === es ? ['/privacidad', '/aviso-legal'] : ['/en/privacy', '/en/legal'];
    for (const p of paths) expect(page.html).toContain(`href="${p}"`);
  });

  it('gives every section a heading', () => {
    const sections = page.html.match(/<section[^>]*>/g) ?? [];
    expect(sections.length).toBeGreaterThanOrEqual(8);
    for (const s of sections) expect(s).toMatch(/aria-labelledby="[a-z-]+"/);
  });

  it('offers section links on small screens, not only from lg up', () => {
    expect(page.html).toMatch(/aria-expanded="false"[^>]*aria-controls=/);
  });

  it('publishes structured data without ratings or offers', () => {
    expect(page.html).toContain('application/ld+json');
    expect(page.html).not.toMatch(/aggregateRating|"offers"/);
  });

  it('carries no prototype language on the commercial surface', () => {
    for (const phrase of [
      'en desarrollo',
      'in development',
      'explorar el ejemplo',
      'explore the example',
      'pausar animación',
      'pause animation',
      'empresa de ejemplo',
      'sample company',
      'ejemplo ficticio',
      'fictional sample',
      'ejemplo interactivo',
      'interactive sample',
      'de ejemplo',
      'versión de prueba',
      'test version',
    ]) {
      expect(page.text).not.toContain(phrase);
    }
  });

  it('stays a landing, not a manual', () => {
    const words = page.text.split(' ').filter(Boolean).length;
    expect(words).toBeLessThan(2200);
  });
});

describe('landing claims', () => {
  it('never offers investment, returns or approval in Spanish', () => {
    for (const phrase of [
      'oportunidad de inversión',
      'invertir en',
      'invierte con nosotros',
      'oportunidades de inversión disponibles',
      'ya tenemos la licencia',
      'licencia otorgada',
      'retorno',
      'rentabilidad',
      'garantizado',
      'deal flow',
      'inversionistas garantizados',
      'financiamiento garantizado',
      'inversionistas verificados',
      'levanta tu ronda',
      'startup aprobada',
      'pre-aprobado',
      'puntaje',
      'escrow',
      'usdc',
      'soroban',
      'sandbox',
      'kyb',
    ]) {
      expect(es.text).not.toContain(phrase);
    }
    expect(es.text).toContain('hoy no intermedia inversiones');
  });

  it('uses the passport vocabulary and keeps the pilot honest', () => {
    expect(es.text).not.toContain('expediente');
    expect(en.text).not.toContain('company file');
    for (const phrase of ['pasaporte', 'business passport', 'acceso con permiso']) {
      expect(es.text).toContain(phrase);
    }
    for (const phrase of ['passport', 'permissioned access']) {
      expect(en.text).toContain(phrase);
    }
    expect(es.text).toContain('construido sobre stellar · piloto');
    expect(en.text).toContain('built on stellar · pilot');
  });

  it('presents investors as part of the platform and SPVs as conditional on authorisation', () => {
    for (const phrase of [
      'inversionistas de la red',
      'spv',
      'trabaja para obtener la autorización',
    ]) {
      expect(es.text).toContain(phrase);
    }
    for (const phrase of [
      'investors in the network',
      'spv',
      'working to obtain the required authorisation',
    ]) {
      expect(en.text).toContain(phrase);
    }
    expect(es.text).toContain('no se ofrece ni se coloca ninguna inversión');
    expect(en.text).toContain('no investment is offered or placed');
    expect(es.text).toContain('no promete ganancias');
    expect(en.text).toContain('does not promise profits');
    // The network does not exist yet: the page says so in plain words.
    expect(es.text).toContain('la red de inversionistas de fondealo está en formación');
    expect(en.text).toContain('the fondealo investor network is being formed');
    expect(es.text).toContain('nada en este sitio es una oferta de valores');
    expect(en.text).toContain('nothing on this site is an offer of securities');
    expect(es.text).not.toContain('te conecta con los inversionistas');
    // The old disclaimer that denied the investor network must not come back.
    expect(es.text).not.toContain('no buscamos inversionistas');
    expect(en.text).not.toContain('do not find investors');
  });

  it('never links to the source code repository', () => {
    for (const p of [es, en]) {
      expect(p.html).not.toMatch(/github\.com/i);
      expect(p.text).not.toMatch(/código fuente|source code/);
    }
  });

  it('does not offer to coordinate with advisers or entities (no such service)', () => {
    expect(es.text).not.toMatch(/coordin/);
    expect(en.text).not.toMatch(/coordinat/);
  });

  it('never names a real company, fund or registry as a partner', () => {
    for (const phrase of ['sunat', 'sunarp', 'sbs', 'smv', 'cavali', 'interbank', 'bcp']) {
      expect(es.text).not.toMatch(new RegExp(`\\b${phrase}\\b`));
    }
  });

  it('never offers investment, returns or approval in English', () => {
    for (const phrase of [
      'investment opportunit',
      'invest with us',
      'licence granted',
      'license granted',
      'invest in',
      'returns',
      'yield',
      'guaranteed',
      'deal flow',
      'verified investors',
      'raise your round',
      'pre-approved',
      'credit score',
      'escrow',
      'usdc',
      'soroban',
      'sandbox',
      'kyb',
    ]) {
      expect(en.text).not.toContain(phrase);
    }
    expect(en.text).toContain('does not lend');
  });
});

describe('landing source', () => {
  const dir = join(process.cwd(), 'src/components/landing');
  const files = [
    join(process.cwd(), 'src/app/page.tsx'),
    join(process.cwd(), 'src/app/en/page.tsx'),
    join(process.cwd(), 'src/app/privacidad/page.tsx'),
    join(process.cwd(), 'src/app/aviso-legal/page.tsx'),
    ...readdirSync(dir)
      .filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'))
      .filter((f) => !f.endsWith('.test.ts'))
      .map((f) => join(dir, f)),
  ];

  it('uses design-system tokens only: no hard-coded hex colours', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('has no text smaller than 12px and no monospace', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
      expect(src, f).not.toMatch(/text-xs\b/);
      expect(src, f).not.toContain('font-mono');
    }
  });
});

const legalPages = {
  privacidad: (await import('@/app/privacidad/page')).default,
  'aviso-legal': (await import('@/app/aviso-legal/page')).default,
  'en/privacy': (await import('@/app/en/privacy/page')).default,
  'en/legal': (await import('@/app/en/legal/page')).default,
};

describe('legal pages', () => {
  it.each(Object.entries(legalPages))('%s renders one h1 and the shared footer', (_k, Page) => {
    const { html } = render(Page as never);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="/onboarding"');
  });

  it('states what the waitlist really stores and how to delete it', () => {
    const { text } = render(legalPages.privacidad as never);
    expect(text).toContain('país de constitución');
    expect(text).toContain('nunca la dirección en sí');
    expect(text).toContain('borremos tus datos');
  });
});
