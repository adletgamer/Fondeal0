import { LegalPage, legalMetadata } from '@/components/landing/legal-page';

export const metadata = legalMetadata('en', 'legal');

export default function LegalEnPage() {
  return <LegalPage locale="en" kind="legal" />;
}
