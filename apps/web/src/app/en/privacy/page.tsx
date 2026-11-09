import { LegalPage, legalMetadata } from '@/components/landing/legal-page';

export const metadata = legalMetadata('en', 'privacy');

export default function PrivacyEnPage() {
  return <LegalPage locale="en" kind="privacy" />;
}
