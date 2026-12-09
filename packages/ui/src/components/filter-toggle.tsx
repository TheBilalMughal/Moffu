import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

interface FilterToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  active: boolean;
  children: ReactNode;
  icon?: ReactNode;
  tone?: 'brand' | 'warning';
}

/** Compact, consistent on/off control for table and insight filters. */
export function FilterToggle({ active, children, icon, tone = 'brand', className, ...props }: FilterToggleProps) {
  const activeClass = tone === 'warning'
    ? 'border-amber-300 bg-amber-50 text-amber-800'
    : 'border-brand-500 bg-brand-50 text-brand-700';

  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1',
        active ? activeClass : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50',
        className,
      )}
      {...props}
    >
      {icon && <span className="flex-shrink-0" aria-hidden="true">{icon}</span>}
      {children}
    </button>
  );
}
