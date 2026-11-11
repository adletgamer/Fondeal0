import { Container } from '@fondealo/ui';
import { getAppTranslator } from '@/lib/app-locale';

/**
 * Shown while any investor view loads its data. It keeps the shape of the
 * page (title, main panel, rows) so nothing jumps when the content arrives.
 */
export default async function InvestLoading() {
  const t = await getAppTranslator();
  const bar = 'rounded-full bg-surface-200 motion-safe:animate-pulse';
  return (
    <main className="pb-20">
      <Container className="py-10">
        <div role="status" aria-live="polite">
          <span className="sr-only">{t('Cargando tu espacio de inversionista…')}</span>
          <div aria-hidden>
            <div className={`h-8 w-64 max-w-full ${bar}`} />
            <div className={`mt-3 h-4 w-80 max-w-full ${bar}`} />
            <div className="mt-8 h-56 rounded-[1.75rem] bg-surface-200 motion-safe:animate-pulse" />
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl bg-surface-200 motion-safe:animate-pulse"
                />
              ))}
            </div>
          </div>
        </div>
      </Container>
    </main>
  );
}
