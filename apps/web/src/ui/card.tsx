import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

const cardVariants = cva('rounded-xl border', {
  variants: {
    tone: {
      default: 'border-border bg-card',
      selected: 'border-success-border bg-card',
      urgent: 'border-destructive-border bg-destructive-soft/70',
      danger: 'border-destructive-muted bg-destructive-soft text-destructive-strong',
      warning: 'border-warning-border bg-warning-soft text-warning-strong',
      empty: 'border-border bg-card text-sm text-muted-foreground',
    },
    arrange: {
      block: '',
      'stack-xs': 'space-y-2',
      'stack-sm': 'space-y-2.5',
      stack: 'space-y-3',
      'stack-lg': 'space-y-4',
      row: 'flex flex-wrap items-center justify-between gap-3',
    },
    effect: { none: '', raised: 'shadow-xs', interactive: 'transition hover:shadow-sm' },
    padding: { none: '', sm: 'p-3.5', default: 'p-4', lg: 'p-5', xl: 'p-6' },
  },
  defaultVariants: { tone: 'default', padding: 'default', arrange: 'block', effect: 'none' },
});

type CardProps = ComponentProps<'div'> & VariantProps<typeof cardVariants> & { asChild?: boolean };

function Card({ className, tone, padding, arrange, effect, asChild = false, ...props }: CardProps) {
  const Comp = asChild ? Slot.Root : 'div';
  return <Comp className={cn(cardVariants({ tone, padding, arrange, effect }), className)} {...props} />;
}

export { Card };
