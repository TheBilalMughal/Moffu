import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

interface FilterBarProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  density?: 'compact' | 'comfortable';
}

/** Shared layout for search, dropdown, date-range and toggle filter controls. */
export function FilterBar({ children, density = 'compact', className, ...props }: FilterBarProps) {
  return (
    <div
      className={cn('flex min-w-0 flex-wrap items-center', density === 'compact' ? 'gap-2' : 'gap-3', className)}
      {...props}
    >
      {children}
    </div>
  );
}
