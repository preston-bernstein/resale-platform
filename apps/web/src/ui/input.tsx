import type { VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { controlVariants } from '@/ui/control';

type InputProps = Omit<ComponentProps<'input'>, 'size'> & VariantProps<typeof controlVariants>;

function Input({ className, size, tone, ...props }: InputProps) {
  return <input className={cn(controlVariants({ size, tone }), className)} {...props} />;
}

export { Input };
