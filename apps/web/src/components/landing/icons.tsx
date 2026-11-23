import { LEVELS, type LayerId, type SignalState, type TrustId } from './content';

type IconProps = { className?: string; size?: number };

const stroke = {
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** One glyph per passport dimension, drawn on a 24 grid. */
export function LayerIcon({ id, className, size = 22 }: IconProps & { id: LayerId }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      {id === 'identity' ? (
        <>
          <rect x="3.5" y="5" width="17" height="14" rx="3" {...stroke} />
          <circle cx="9" cy="11" r="2.2" {...stroke} />
          <path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14.5 10h3M14.5 13.5h3" {...stroke} />
        </>
      ) : id === 'compliance' ? (
        <>
          <path d="M12 3.5 5 6.5v5c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9v-5l-7-3Z" {...stroke} />
          <path d="m9 12 2.2 2.2L15.5 10" {...stroke} />
        </>
      ) : id === 'financial' ? (
        <>
          <circle cx="12" cy="12" r="8.5" {...stroke} />
          <path
            d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2-.4-2.5-1.2M12 6.5V8M12 16v1.5"
            {...stroke}
          />
        </>
      ) : id === 'operations' ? (
        <path d="M4 19.5h16M7 16v-4M12 16V8M17 16V5" {...stroke} />
      ) : (
        <>
          <path d="M4.5 18.5 10 13l3.5 3.5 6-6.5" {...stroke} />
          <path d="M15 10h4.5v4.5" {...stroke} />
        </>
      )}
    </svg>
  );
}

/**
 * Level marks differ by shape, not colour alone: a dashed ring when there is
 * no data yet, otherwise five bars with as many filled as the level reached.
 */
export function StateMark({ state, size = 14 }: { state: SignalState; size?: number }) {
  if (state !== 'pending') {
    const filled = LEVELS.indexOf(state) + 1;
    return (
      <svg
        aria-hidden
        viewBox="0 0 22 12"
        width={Math.round(size * 1.6)}
        height={size}
        fill="none"
        className="shrink-0"
      >
        {LEVELS.map((l, i) => (
          <rect
            key={l}
            x={i * 4.5}
            y={10 - (i + 1) * 2}
            width="3"
            height={(i + 1) * 2}
            rx="1"
            fill="currentColor"
            opacity={i < filled ? 1 : 0.28}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className="shrink-0"
    >
      <circle
        cx="8"
        cy="8"
        r="6.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="2.6 2.4"
      />
    </svg>
  );
}

export function CheckIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      <path d="m3.5 8.5 3 3 6-7" {...stroke} strokeWidth={1.8} />
    </svg>
  );
}

export function CrossIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      <path d="m4.5 4.5 7 7m0-7-7 7" {...stroke} strokeWidth={1.8} />
    </svg>
  );
}

export function LockIcon({ className, size = 14 }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.6" {...stroke} strokeWidth={1.5} />
      <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" {...stroke} strokeWidth={1.5} />
    </svg>
  );
}

export function ArrowIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      <path d="M3 8h10m-4-4 4 4-4 4" {...stroke} strokeWidth={1.9} />
    </svg>
  );
}

export function PlusIcon({ className, size = 18 }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      <path d="M8 3v10M3 8h10" {...stroke} strokeWidth={1.8} />
    </svg>
  );
}

/** Trust principles, same 24 grid and stroke as the layer icons. */
export function TrustIcon({ id, className, size = 24 }: IconProps & { id: TrustId }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      className={className}
    >
      {id === 'permission' ? (
        <>
          <circle cx="8.5" cy="12" r="4" {...stroke} />
          <path d="M12.5 12h8M17.5 12v3M20.5 12v2" {...stroke} />
        </>
      ) : id === 'revocable' ? (
        <>
          <path d="M5 9h10a4.5 4.5 0 0 1 0 9H9" {...stroke} />
          <path d="m8.5 5.5-3.5 3.5 3.5 3.5" {...stroke} />
        </>
      ) : id === 'offchain' ? (
        <>
          <ellipse cx="12" cy="6.5" rx="7" ry="2.5" {...stroke} />
          <path
            d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"
            {...stroke}
          />
        </>
      ) : (
        <>
          <path
            d="M12 3.5 14.2 5l2.7-.2.9 2.5 2.2 1.6-.8 2.6.8 2.6-2.2 1.6-.9 2.5-2.7-.2L12 20.5 9.8 19l-2.7.2-.9-2.5L4 15.1l.8-2.6L4 9.9l2.2-1.6.9-2.5 2.7.2L12 3.5Z"
            {...stroke}
          />
          <path d="m8.8 12.2 2.2 2.2 4.2-4.6" {...stroke} />
        </>
      )}
    </svg>
  );
}
