import { WaitlistCountry, WaitlistProfile } from '@fondealo/database';
import { describe, expect, it } from 'vitest';
import {
  WAITLIST_CONSENT_NOTICE,
  WAITLIST_CONSENT_NOTICE_EN,
  WAITLIST_CONSENT_TEXT,
  WAITLIST_COUNTRIES,
  WAITLIST_COUNTRY_LABELS,
  WAITLIST_PROFILES,
  WAITLIST_PROFILE_LABELS,
} from './waitlist';

describe('waitlist options', () => {
  it('match the Prisma enums exactly, so the form can never submit an unknown value', () => {
    expect([...WAITLIST_PROFILES].sort()).toEqual(Object.values(WaitlistProfile).sort());
    expect([...WAITLIST_COUNTRIES].sort()).toEqual(Object.values(WaitlistCountry).sort());
  });

  it('have a Spanish label for every option', () => {
    for (const p of WAITLIST_PROFILES) expect(WAITLIST_PROFILE_LABELS[p]).toBeTruthy();
    for (const c of WAITLIST_COUNTRIES) expect(WAITLIST_COUNTRY_LABELS[c]).toBeTruthy();
  });

  it('never offer investment or promise returns', () => {
    const copy = [
      ...Object.values(WAITLIST_PROFILE_LABELS),
      ...Object.values(WAITLIST_COUNTRY_LABELS),
      WAITLIST_CONSENT_TEXT,
      ...WAITLIST_CONSENT_NOTICE.map((i) => i.detail),
    ]
      .join(' ')
      .toLowerCase();
    for (const banned of ['invertir', 'inversión', 'retorno', 'rentabilidad', 'garantiz']) {
      expect(copy).not.toContain(banned);
    }
  });

  it('inform what Ley 29733 asks for before consent, in both languages', () => {
    for (const notice of [WAITLIST_CONSENT_NOTICE, WAITLIST_CONSENT_NOTICE_EN]) {
      expect(notice).toHaveLength(6);
      const text = notice.map((i) => i.detail).join(' ');
      for (const processor of ['Vercel', 'Neon', 'Resend']) expect(text).toContain(processor);
    }
    const es = WAITLIST_CONSENT_NOTICE.map((i) => i.detail).join(' ');
    expect(es).toContain('Estados Unidos');
    expect(es).toContain('Autoridad Nacional de Protección de Datos Personales');
    expect(es).toMatch(/hasta que pidas borrarlos/);
    expect(es).toMatch(/Nunca documentos, RUC, DNI/);
  });
});
