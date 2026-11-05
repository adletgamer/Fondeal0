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
const researchCrmMigration = readFileSync(
  new URL(
    '../prisma/research/migrations/20261105160000_relationship_crm/migration.sql',
    import.meta.url,
  ),
  'utf8',
);
const contactCrmMigration = readFileSync(
  new URL(
    '../prisma/contact/migrations/20261105160000_relationship_crm/migration.sql',
    import.meta.url,
  ),
  'utf8',
);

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
    expect(contactSchema).toMatch(/participantRef\s+String\s+@unique/);
    expect(contactSchema).toMatch(/fullName\s+String\?/);
    expect(contactSchema).toMatch(/email\s+String\?/);
    expect(contactSchema).toMatch(/phone\s+String\?/);
    expect(researchSchema).not.toMatch(/model ResearchContact\s*\{/);
    expect(researchSchema).toMatch(/model CrmLead\s*\{[\s\S]*?contactRef\s+String\?/);
    expect(researchSchema).not.toMatch(/model CrmLead\s*\{[^}]*\b(email|phone|fullName)\b/);
    expect(contactSchema).toMatch(
      /model CrmLeadContact\s*\{[\s\S]*?contactRef\s+String\s+@unique[\s\S]*?email\s+String\?[\s\S]*?phone\s+String\?/,
    );
  });

  it('keeps CRM independent from product database and stores stage/activity history', () => {
    expect(researchSchema).toContain('enum CrmLeadStage');
    expect(researchSchema).toContain('model CrmLeadActivity');
    expect(researchSchema).toContain('linkedBusinessRef');
    expect(researchSchema).not.toContain('@fondealo/database');
    expect(packageManifest).not.toContain('@fondealo/database');
  });

  it('keeps the CRM migrations additive and contact fields in the contact database migration', () => {
    expect(researchCrmMigration).toContain('CREATE TYPE "CrmLeadStage"');
    expect(researchCrmMigration).toContain('CREATE TABLE "CrmLead"');
    expect(researchCrmMigration).toContain('CREATE TABLE "CrmLeadActivity"');
    expect(researchCrmMigration).not.toMatch(/"(email|phone|fullName)"/i);
    expect(contactCrmMigration).toContain('CREATE TABLE "CrmLeadContact"');
    expect(contactCrmMigration).toMatch(/"email" TEXT/);
    expect(contactCrmMigration).toMatch(/"phone" TEXT/);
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
