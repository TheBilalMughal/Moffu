import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

const buttonVariants = cva(
  // Base â€” no pill/capsule radius, purposeful motion
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-500 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        dark:
          'bg-neutral-950 text-white hover:bg-brand-500 focus-visible:ring-brand-500',
        primary:
          'bg-brand-500 text-white hover:bg-brand-600 focus-visible:ring-brand-500',
        secondary:
          'bg-neutral-100 text-neutral-800 hover:bg-neutral-200 focus-visible:ring-neutral-500',
        outline:
          'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50',
        ghost:
          'bg-transparent text-neutral-700 hover:bg-neutral-100 focus-visible:ring-neutral-500',
        destructive:
          'bg-danger-DEFAULT text-white hover:bg-danger-dark focus-visible:ring-danger-DEFAULT',
        link: 'text-brand-500 underline-offset-4 hover:underline focus-visible:ring-brand-500',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-9 px-4 py-2',
        lg: 'h-10 px-6 text-base',
        icon: 'h-9 w-9 px-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    const isDisabled = Boolean(disabled || loading);
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={isDisabled}
        aria-disabled={isDisabled}
        {...props}
      >
        {loading ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
            <span className="sr-only">Loading</span>
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };

/** Consistent primary action used in page headers. */
export function PageActionButton(props: Omit<ButtonProps, 'variant' | 'size'>) {
  return <Button {...props} variant="dark" size="md" />;
}

