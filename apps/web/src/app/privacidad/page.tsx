import { LegalPage, legalMetadata } from '@/components/landing/legal-page';

export const metadata = legalMetadata('es', 'privacy');

export default function PrivacyPage() {
  return <LegalPage locale="es" kind="privacy" />;
}
