import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-transparent font-medium cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        success: 'bg-success text-primary-foreground font-semibold hover:bg-success-hover',
        warning: 'bg-warning text-primary-foreground font-semibold hover:bg-warning-hover',
        destructive: 'bg-destructive text-primary-foreground font-semibold hover:bg-destructive-hover',
        outline: 'border-input bg-card text-foreground-soft hover:bg-background',
        'destructive-outline': 'border-destructive-border text-destructive hover:bg-destructive-soft',
        secondary: 'bg-muted text-foreground hover:bg-muted-hover',
        ghost: 'text-foreground hover:bg-muted',
      },
      size: {
        icon: 'px-2 py-1.5 text-xs',
        xs: 'px-2.5 py-1 text-xs',
        sm: 'px-3 py-1.5 text-xs',
        default: 'px-3.5 py-2 text-xs',
        lg: 'px-5 py-2.5 text-sm font-semibold',
      },
      shape: { default: '', pill: 'rounded-full' },
    },
    defaultVariants: { variant: 'default', size: 'default', shape: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

function Button({ className, variant, size, shape, asChild = false, type = 'button', ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, shape }), className);
  if (asChild) return <Slot.Root className={classes} {...props} />;
  return <button type={type} className={classes} {...props} />;
}

export { Button };
