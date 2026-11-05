import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const researchSchema = readFileSync(
  new URL('../prisma/research/schema.prisma', import.meta.url),
  'utf8',
);
const contactSchema = readFileSync(
  new URL('../prisma/contact/schema.prisma', import.meta.url),
  'utf8',
);
const clientEntry = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const packageManifest = readFileSync(new URL('../package.json', import.meta.url), 'utf8');

describe('research database isolation', () => {
  it('uses separate PostgreSQL URLs for the research corpus and identifying contacts', () => {
    expect(researchSchema).toMatch(/provider\s*=\s*"postgresql"/);
    expect(researchSchema).toContain('env("RESEARCH_DATABASE_URL")');
    expect(researchSchema).toContain('env("RESEARCH_DATABASE_URL_UNPOOLED")');
    expect(contactSchema).toMatch(/provider\s*=\s*"postgresql"/);
    expect(contactSchema).toContain('env("RESEARCH_CONTACT_DATABASE_URL")');
    expect(contactSchema).toContain('env("RESEARCH_CONTACT_DATABASE_URL_UNPOOLED")');
  });

  it('keeps identifiable contact fields in the contact schema only', () => {
    expect(contactSchema).toMatch(/model ResearchContact\s*\{/);
    expect(contactSchema).toContain('participantRef String   @unique');
    expect(contactSchema).toMatch(/fullName\s+String\?/);
    expect(contactSchema).toMatch(/email\s+String\?/);
    expect(contactSchema).toMatch(/phone\s+String\?/);
    expect(researchSchema).not.toMatch(/model ResearchContact\s*\{/);
  });

  it('makes participant and activity creation idempotent', () => {
    expect(researchSchema).toMatch(/participantCode\s+String\s+@unique/);
    expect(researchSchema).toMatch(/idempotencyKey\s+String\?\s+@unique/);
    expect(researchSchema).toMatch(
      /model RecruitmentActivity\s*\{[\s\S]*?idempotencyKey String\?\s+@unique/,
    );
  });

  it('uses only the isolated research and contact Prisma clients', () => {
    expect(clientEntry).toContain("from '../generated/research/index.js'");
    expect(clientEntry).toContain("from '../generated/contact/index.js'");
    expect(packageManifest).not.toContain('@fondealo/database');
  });
});
