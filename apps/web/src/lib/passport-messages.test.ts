import { describe, expect, it } from 'vitest';
import { KybStatus } from '@fondealo/types';
import { APP_MESSAGES, appTranslator } from './app-copy';
import {
  PROFILE_LABEL,
  PROVENANCE_LABEL,
  buildPassportReadiness,
  type BusinessProfile,
} from './passport-readiness';

const en = appTranslator('en');
/** A key is covered when it, or a `{p0}` pattern it fills, has an English entry. */
const covered = (s: string) => Boolean(APP_MESSAGES[s]) || en(s) !== s;

describe('passport copy has an English version', () => {
  it('covers every dimension, question, gap, evidence note and roadmap step', () => {
    const strings = new Set<string>([
      ...Object.values(PROVENANCE_LABEL),
      ...Object.values(PROFILE_LABEL),
    ]);
    const profiles: (BusinessProfile | null)[] = [null, 'mype', 'startup', 'growth_sme'];
    for (const profile of profiles) {
      for (const source of ['database', 'chain', 'demo'] as const) {
        for (const kybStatus of [KybStatus.Accepted, KybStatus.Processing, KybStatus.Rejected]) {
          const r = buildPassportReadiness({
            profile,
            source,
            kybStatus,
            kybProvider: kybStatus === KybStatus.Accepted ? 'didit' : 'sandbox',
            evidence: [
              { kind: 'registration', status: 'Declared', sourceType: 'self-declared' },
              { kind: 'ownership', status: 'Declared', sourceType: 'synthetic' },
              { kind: 'address', status: 'Declared', sourceType: 'self-declared' },
              { kind: 'tax-id', status: 'Declared', sourceType: 'self-declared' },
            ],
            loansTotal: 3,
            loansRepaid: 2,
          });
          for (const d of r.dimensions) {
            strings.add(d.title).add(d.question);
            d.gaps.forEach((g) => strings.add(g));
            d.items.forEach((it) => {
              strings.add(it.label);
              if (it.note) strings.add(it.note);
            });
          }
          r.roadmap.forEach((s) => strings.add(s.title).add(s.dimension));
        }
      }
    }
    const missing = [...strings].filter((s) => !covered(s));
    expect(missing).toEqual([]);
  });

  it('fills numbers into translated templates', () => {
    expect(en('2 de 3 préstamos pagados a tiempo')).toBe('2 of 3 loans repaid on time');
    expect(en('Perfil: {p0}', { p0: 'por confirmar' })).toBe('Profile: to be confirmed');
    expect(appTranslator('es')('Perfil: {p0}', { p0: 'MYPE' })).toBe('Perfil: MYPE');
  });
});
