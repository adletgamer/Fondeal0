import { LegalPage, legalMetadata } from '@/components/landing/legal-page';

export const metadata = legalMetadata('es', 'legal');

export default function AvisoLegalPage() {
  return <LegalPage locale="es" kind="legal" />;
}
