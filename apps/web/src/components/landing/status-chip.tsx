import { cn } from '@fondealo/ui';
import type { SignalState } from './content';
import { StateMark } from './icons';

const TONE: Record<SignalState, string> = {
  declared: 'border-l-blue/45 bg-l-blue/10 text-l-blue',
  document: 'border-l-blue/60 bg-l-blue/15 text-l-blue',
  source: 'border-l-electric/60 bg-l-electric/15 text-l-aqua',
  third_party: 'border-l-electric/60 bg-l-electric/15 text-l-aqua',
  recorded: 'border-l-electric/70 bg-l-electric/20 text-l-aqua',
  pending: 'border-dashed border-l-mist/60 bg-transparent text-l-mist',
};

/** One of the five levels of backing (ADR-0013), or "pending" when there is no data. */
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
