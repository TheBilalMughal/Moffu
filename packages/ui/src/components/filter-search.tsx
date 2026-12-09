import type { InputHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

interface FilterSearchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'> {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

/** Search field sized and styled to align with shared filter dropdowns. */
export function FilterSearch({ value, onChange, placeholder = 'Search…', ariaLabel, className, ...props }: FilterSearchProps) {
  return (
    <div className={cn('relative flex h-9 min-w-0 items-center', className)}>
      <svg className="pointer-events-none absolute left-2.5 h-4 w-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
      <input
        {...props}
        type="search"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-9 w-full min-w-0 rounded-lg border border-neutral-300 bg-white py-0 pl-8 pr-3 text-sm text-neutral-800 shadow-sm outline-none transition-colors placeholder:text-neutral-400 hover:border-neutral-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
      />
    </div>
  );
}
