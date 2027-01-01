import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const badgeVariants = cva('inline-flex w-fit shrink-0 items-center rounded-full', {
  variants: {
    variant: {
      neutral: 'bg-muted text-subtle-foreground',
      success: 'bg-success-muted text-success-strong',
      danger: 'bg-destructive-muted text-destructive-strong',
      info: 'bg-info-muted text-info',
      accent: 'bg-accent-muted text-accent',
      alert: 'bg-destructive-highlight text-primary-foreground',
      attention: 'bg-warning-highlight text-brand-foreground',
    },
    size: {
      tag: 'px-2 py-0.5 text-2xs font-medium',
      count: 'px-2 py-0.5 text-xs font-semibold',
      default: 'px-2.5 py-1 text-xs font-bold',
    },
  },
  defaultVariants: { variant: 'neutral', size: 'default' },
});

function Badge({ className, variant, size, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}

export { Badge };
