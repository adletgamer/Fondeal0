import { PrismaClient as ResearchPrismaClient } from '../generated/research/index.js';
import { PrismaClient as ContactPrismaClient } from '../generated/contact/index.js';

const globalForResearch = globalThis as unknown as {
  researchPrisma?: ResearchPrismaClient;
  contactPrisma?: ContactPrismaClient;
};

export const researchDb = globalForResearch.researchPrisma ?? new ResearchPrismaClient();
export const researchContactDb = globalForResearch.contactPrisma ?? new ContactPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForResearch.researchPrisma = researchDb;
  globalForResearch.contactPrisma = researchContactDb;
}

export * from '../generated/research/index.js';
