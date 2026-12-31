import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const alertVariants = cva('rounded-lg text-sm', {
  variants: {
    variant: {
      inverse: 'bg-primary px-4 py-2.5 text-primary-foreground',
      success: 'border border-success-border bg-success-soft px-4 py-2.5 text-success-heading',
      warning: 'flex items-center gap-2 border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-strong',
      danger: 'border border-destructive-muted bg-destructive-soft px-4 py-2.5 text-destructive-strong',
    },
  },
  defaultVariants: { variant: 'inverse' },
});

function Alert({ className, variant, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  const role = variant === 'danger' ? 'alert' : 'status';
  return <div role={role} className={cn(alertVariants({ variant }), className)} {...props} />;
}

export { Alert };
