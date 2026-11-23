export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-5 py-10" aria-label="Cargando workspace">
      <div className="h-8 w-64 rounded bg-surface-200" />
      <div className="mt-3 h-4 w-96 max-w-full rounded bg-surface-200" />
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-32 rounded-2xl bg-surface-100" />
        ))}
      </div>
    </div>
  );
}
