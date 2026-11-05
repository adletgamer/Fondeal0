'use client';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-[60vh] place-items-center px-5">
      <section
        role="alert"
        className="max-w-lg rounded-2xl border border-danger-text/30 bg-surface-100 p-7"
      >
        <h1 className="text-xl font-semibold">No se pudo cargar esta sección</h1>
        <p className="mt-2 text-sm leading-6 text-ink-muted">
          El servicio de investigación no respondió. No mostraremos datos de ejemplo como si fueran
          reales.
        </p>
        <button
          onClick={reset}
          className="mt-5 min-h-11 rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
          type="button"
        >
          Reintentar
        </button>
      </section>
    </main>
  );
}
