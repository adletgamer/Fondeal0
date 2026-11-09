import { cn } from '@fondealo/ui';
import type { SignalState } from './content';
import { StateMark } from './icons';

const TONE: Record<SignalState, string> = {
  verified: 'border-l-electric/60 bg-l-electric/15 text-l-aqua',
  declared: 'border-l-blue/45 bg-l-blue/10 text-l-blue',
  pending: 'border-dashed border-l-mist/60 bg-transparent text-l-mist',
};

/** Declarado / Pendiente / Verificado, the passport's only three states. */
export function StatusChip({
  state,
  label,
  className,
}: {
  state: SignalState;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 border text-[13px] font-semibold',
        TONE[state],
        className,
      )}
    >
      <StateMark state={state} />
      {label}
    </span>
  );
}
