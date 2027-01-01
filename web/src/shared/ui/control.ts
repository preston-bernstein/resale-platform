import { cva } from 'class-variance-authority';

/** The shared look of every text input, textarea and select. */
export const controlVariants = cva(
  'w-full min-w-0 rounded-lg border bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
  {
    variants: {
      size: {
        default: 'px-3 py-2 text-sm',
        sm: 'px-2.5 py-1.5 text-xs',
        xs: 'px-2 py-1 text-xs',
      },
      tone: { default: 'border-input', danger: 'border-destructive-border' },
    },
    defaultVariants: { size: 'default', tone: 'default' },
  },
);
