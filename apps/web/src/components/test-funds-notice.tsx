import type { appTranslator } from '@/lib/app-copy';
import { AlertTriangle } from './icons';

/** The two sentences every investor view must show. Tests import these keys. */
export const TEST_FUNDS_LABEL = 'Saldos de prueba, no es dinero real';
export const TEST_FUNDS_DETAIL =
  'Lo que ves aquí son escenarios simulados en Testnet. Las tasas no son una oferta ni un rendimiento esperado.';

/**
 * Persistent notice on every investor view (rendered by the invest layout, so
 * no page can forget it). Not dismissible: the network is still being built
 * and nothing here is an investment.
 */
export function TestFundsNotice({ t }: { t: ReturnType<typeof appTranslator> }) {
  return (
    <div role="note" className="border-b border-line bg-surface-100 px-4 py-3 text-sm">
      <p className="mx-auto flex max-w-6xl items-start gap-2.5 text-ink-muted">
        <AlertTriangle width={18} height={18} aria-hidden className="mt-0.5 shrink-0 text-ink" />
        <span>
          <strong className="font-semibold text-ink">{t(TEST_FUNDS_LABEL)}.</strong>{' '}
          {t(TEST_FUNDS_DETAIL)}
        </span>
      </p>
    </div>
  );
}
