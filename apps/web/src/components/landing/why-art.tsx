/**
 * Line illustrations for "Por qué Fondealo". Drawn on a 400×260 grid and
 * coloured only through CSS variables (`--ill-*`, see `.why-card` in
 * globals.css), so the hover state can recolour them as a whole.
 */
import type { WhyArtId } from './content';

const line = {
  stroke: 'var(--ill-line)',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
const accent = { ...line, stroke: 'var(--ill-accent)' };

function Record() {
  return (
    <>
      {/* Two sheets behind, the passport in front. */}
      <rect x="150" y="34" width="150" height="176" rx="14" fill="var(--ill-soft)" {...line} />
      <rect x="128" y="50" width="150" height="176" rx="14" fill="var(--ill-soft)" {...line} />
      <rect x="104" y="66" width="156" height="176" rx="14" fill="var(--ill-panel)" {...line} />
      <circle cx="132" cy="96" r="11" {...accent} />
      <path d="M127 96.5l3.5 3.5 6.5-7" {...accent} />
      <path d="M152 91h64M152 102h40" {...line} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${i * 30})`}>
          <path d="M122 132h116" {...line} strokeOpacity={0.35} />
          <circle cx="128" cy="148" r="4" {...(i < 2 ? accent : line)} />
          <path d={`M142 148h${[70, 52, 84][i]}`} {...line} />
        </g>
      ))}
    </>
  );
}

function States() {
  const rows = [
    { y: 70, w: 120, kind: 'verified' },
    { y: 130, w: 96, kind: 'declared' },
    { y: 190, w: 70, kind: 'pending' },
  ] as const;
  return (
    <>
      {rows.map((r) => (
        <g key={r.y}>
          <rect
            x="40"
            y={r.y - 20}
            width="200"
            height="40"
            rx="10"
            fill="var(--ill-panel)"
            {...line}
          />
          {r.kind === 'verified' ? (
            <>
              <circle cx="62" cy={r.y} r="8" fill="var(--ill-accent)" />
              <path
                d={`M58 ${r.y}l3 3 5-6`}
                stroke="var(--ill-panel)"
                strokeWidth="1.8"
                fill="none"
              />
            </>
          ) : r.kind === 'declared' ? (
            <>
              <circle cx="62" cy={r.y} r="7.5" {...line} />
              <circle cx="62" cy={r.y} r="2.5" fill="var(--ill-line)" />
            </>
          ) : (
            <circle cx="62" cy={r.y} r="7.5" {...line} strokeDasharray="3 3" />
          )}
          <path d={`M82 ${r.y}h${r.w}`} {...line} />
        </g>
      ))}
      {/* The verified row points at its source. */}
      <path d="M240 70h40c10 0 16 6 16 16v14" {...accent} strokeDasharray="4 4" />
      <path d="M296 100l-4-6M296 100l4-6" {...accent} />
      <path
        d="M276 108h34l14 14v62a6 6 0 0 1-6 6h-42a6 6 0 0 1-6-6v-70a6 6 0 0 1 6-6Z"
        fill="var(--ill-panel)"
        {...line}
      />
      <path d="M310 108v14h14M282 138h30M282 152h30M282 166h18" {...line} />
    </>
  );
}

function Round() {
  // A floor grid in perspective with traction climbing across it.
  const xs = [-120, -60, 0, 60, 120, 180, 240];
  return (
    <>
      {xs.map((x) => (
        <path
          key={x}
          d={`M${200 + x * 0.45} 120L${200 + x * 1.6} 250`}
          {...line}
          strokeOpacity={0.4}
        />
      ))}
      {[150, 180, 215, 250].map((y) => (
        <path
          key={y}
          d={`M${200 - (y - 120) * 1.5} ${y}H${200 + (y - 120) * 2.4}`}
          {...line}
          strokeOpacity={0.4}
        />
      ))}
      <path
        d="M70 200C120 196 150 180 185 168s70-40 100-64 50-50 70-60"
        {...accent}
        strokeWidth={2}
      />
      {[
        [185, 168],
        [285, 104],
        [355, 44],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="5" fill="var(--ill-panel)" {...accent} strokeWidth={2} />
      ))}
      <rect x="236" y="40" width="96" height="34" rx="8" fill="var(--ill-panel)" {...line} />
      <path d="M248 52h44M248 62h28" {...line} />
      <rect x="64" y="122" width="88" height="34" rx="8" fill="var(--ill-panel)" {...line} />
      <path d="M76 134h40M76 144h56" {...line} />
    </>
  );
}

function Access() {
  return (
    <>
      <ellipse cx="200" cy="140" rx="150" ry="62" {...line} strokeDasharray="4 6" />
      <ellipse cx="200" cy="140" rx="96" ry="38" {...line} strokeOpacity={0.4} />
      <path
        d="M200 92l40 15v28c0 24-17 42-40 50-23-8-40-26-40-50v-28l40-15Z"
        fill="var(--ill-panel)"
        {...accent}
        strokeWidth={2}
      />
      <rect x="185" y="132" width="30" height="24" rx="5" {...accent} />
      <path d="M191 132v-7a9 9 0 0 1 18 0v7" {...accent} />
      {/* Three recipients on the orbit: two allowed, one not. */}
      {[
        { x: 58, y: 120, ok: true },
        { x: 342, y: 120, ok: true },
        { x: 268, y: 196, ok: false },
      ].map((n) => (
        <g key={n.x}>
          <circle cx={n.x} cy={n.y} r="16" fill="var(--ill-panel)" {...(n.ok ? accent : line)} />
          {n.ok ? (
            <path d={`M${n.x - 6} ${n.y}l4 4 8-8`} {...accent} strokeWidth={2} />
          ) : (
            <path
              d={`M${n.x - 5} ${n.y - 5}l10 10M${n.x + 5} ${n.y - 5}l-10 10`}
              {...line}
              strokeWidth={2}
            />
          )}
        </g>
      ))}
    </>
  );
}

export function WhyArt({ id }: { id: WhyArtId }) {
  return (
    <svg aria-hidden viewBox="0 0 400 260" className="h-full w-full" fill="none">
      {id === 'record' ? (
        <Record />
      ) : id === 'states' ? (
        <States />
      ) : id === 'round' ? (
        <Round />
      ) : (
        <Access />
      )}
    </svg>
  );
}
